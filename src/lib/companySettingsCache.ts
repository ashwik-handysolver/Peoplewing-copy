import { cached, invalidate } from "@/lib/sessionCache";
import { SUPABASE_PROJECT_REF } from "@/integrations/supabase/env";

// Only non-personal company settings belong here, never permissions or records.
const PREFIX = `peoplewing:company-settings:v1:${SUPABASE_PROJECT_REF}:`;
const VERSION = 1;

export function invalidateCompanySettings(prefix = "") {
  invalidate(`company:${prefix}`);
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`${PREFIX}${prefix}`)) localStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. The in-memory cache still works. */ }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(PREFIX)) invalidate("company:");
  });
}

export function companySettingsCached<T>(key: string, loader: () => Promise<T>, ttlMs: number): Promise<T> {
  return cached(`company:${key}`, async () => {
    const load = async () => {
      try {
        const raw = localStorage.getItem(`${PREFIX}${key}`);
        if (raw) {
          const entry = JSON.parse(raw);
          if (entry.version === VERSION && entry.expires > Date.now() && "value" in entry) return entry.value as T;
          localStorage.removeItem(`${PREFIX}${key}`);
        }
      } catch { /* Ignore corrupt or unavailable storage, not provider errors. */ }
      const value = await loader();
      try {
        localStorage.setItem(`${PREFIX}${key}`, JSON.stringify({ version: VERSION, expires: Date.now() + ttlMs, value }));
      } catch { /* Quota/security failures must not block a successful read. */ }
      return value;
    };
    // Concurrent tabs share the same settings read instead of duplicating it.
    if (typeof navigator !== "undefined" && navigator.locks) {
      return navigator.locks.request(`${PREFIX}${key}`, load);
    }
    return load();
  }, 0); // Persisted expiry remains authoritative, including after reloads.
}