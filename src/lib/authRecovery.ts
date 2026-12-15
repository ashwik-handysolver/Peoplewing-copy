import type { Session } from "@supabase/supabase-js";
import { SUPABASE_PROJECT_REF } from "@/integrations/supabase/env";

const RECOVERY_LOCK = "peoplewing-auth-recovery";
const LEASE_KEY = "peoplewing:auth-recovery-lease";
const LEASE_MS = 8_000;
const WAIT_STEP_MS = 100;

type SessionReader = () => Promise<{
  data: { session: Session | null };
  error: { message?: string; status?: number; code?: string } | null;
}>;

type LockManagerLike = {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
};

export function authErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "unknown";
  const candidate = error as { status?: number; code?: string };
  return String(candidate.status ?? candidate.code ?? "unknown");
}

export function isRefreshConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { message?: string; status?: number; code?: string };
  const message = String(candidate.message ?? "").toLowerCase();
  return candidate.status === 409 || candidate.code === "409" || message.includes("concurrent token refresh");
}

export function logAuthDiagnostic(event: string, error?: unknown) {
  console.info("[auth]", {
    event,
    timestamp: new Date().toISOString(),
    origin: window.location.origin,
    code: error ? authErrorCode(error) : undefined,
  });
}

async function withLease<T>(task: () => Promise<T>): Promise<T> {
  const owner = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + LEASE_MS;

  while (Date.now() < deadline) {
    let acquired = false;
    try {
      const current = JSON.parse(localStorage.getItem(LEASE_KEY) || "null") as { owner?: string; expires?: number } | null;
      if (!current?.expires || current.expires < Date.now()) {
        localStorage.setItem(LEASE_KEY, JSON.stringify({ owner, expires: Date.now() + LEASE_MS }));
        const confirmed = JSON.parse(localStorage.getItem(LEASE_KEY) || "null") as { owner?: string } | null;
        acquired = confirmed?.owner === owner;
      }
    } catch {
      return task();
    }

    if (acquired) {
      try {
        return await task();
      } finally {
        try {
          const current = JSON.parse(localStorage.getItem(LEASE_KEY) || "null") as { owner?: string } | null;
          if (current?.owner === owner) localStorage.removeItem(LEASE_KEY);
        } catch {
          // Storage may become unavailable while the page is suspended.
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
  }

  return task();
}

async function withRecoveryLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  if (locks) return locks.request(RECOVERY_LOCK, task);
  return withLease(task);
}

/**
 * Waits for the tab that won refresh-token rotation, then reads its session.
 * This deliberately never calls refreshSession: Supabase auto-refresh is the
 * only refresh owner.
 */
export async function recoverSessionOnce(readSession: SessionReader): Promise<Session | null> {
  return withRecoveryLock(async () => {
    const jitterMs = 450 + Math.floor(Math.random() * 550);
    await new Promise((resolve) => setTimeout(resolve, jitterMs));
    const { data, error } = await readSession();
    if (error) {
      logAuthDiagnostic("session-recovery-failed", error);
      return null;
    }
    logAuthDiagnostic(data.session ? "session-recovered" : "session-recovery-empty");
    return data.session;
  });
}
/** Temporary server/network failures (5xx, timeouts, offline) — never mean the session is invalid. */
export function isTransientAuthError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const c = error as { message?: string; status?: number; name?: string };
  const status = Number(c.status ?? 0);
  if (status >= 500 || status === 0 || status === 408 || status === 429) return true;
  const msg = `${c.name ?? ""} ${c.message ?? ""}`.toLowerCase();
  return /fetch|network|timeout|timed out|gateway|upstream|retryable|load failed/.test(msg);
}

/** Reads the last saved session for this origin without contacting the server. */
export function readCachedSession(): Session | null {
  try {
    const host = window.location.hostname.replace(/[^a-z0-9.-]/gi, "-").toLowerCase();
    const raw = localStorage.getItem(`sb-${SUPABASE_PROJECT_REF}-auth-token-${host}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const session = (parsed?.currentSession ?? parsed) as Session | null;
    return session?.user ? session : null;
  } catch {
    return null;
  }
}

/** Capped exponential backoff with jitter: ~2s, 4s, 8s, 16s, 30s. */
export function backoffDelay(attempt: number): number {
  const base = Math.min(30_000, 2_000 * 2 ** attempt);
  return Math.round(base * (0.7 + Math.random() * 0.6));
}
