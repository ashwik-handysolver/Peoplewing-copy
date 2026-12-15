import { supabase } from "@/integrations/supabase/client";

/**
 * Lightweight liveness probe against the Data API.
 * Uses a HEAD-style count query so no rows travel over the wire.
 */
export async function probeSupabase(timeoutMs = 8000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { error } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .abortSignal(controller.signal)
      .limit(1);
    // Permission/RLS errors still prove the API is alive; only transport /
    // upstream failures count as unhealthy.
    if (!error) return true;
    const msg = `${error.message ?? ""} ${(error as any).code ?? ""}`.toLowerCase();
    const transportFailure =
      msg.includes("fetch") ||
      msg.includes("network") ||
      msg.includes("abort") ||
      msg.includes("timeout") ||
      msg.includes("502") ||
      msg.includes("503") ||
      msg.includes("504") ||
      msg.includes("upstream");
    return !transportFailure;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Are all realtime channels in a usable state? */
export function realtimeIsHealthy(): boolean {
  const channels = supabase.getChannels();
  if (channels.length === 0) return true;
  return !channels.some((c) => c.state === "errored" || c.state === "closed");
}

/**
 * Safe, in-place recovery: reconnect realtime once. Supabase auto-refresh is
 * the sole auth-token refresh owner.
 * Individual screens remain responsible for refreshing their own visible data.
 * No page reload required.
 */
export async function recoverSupabase(): Promise<void> {
  try {
    supabase.realtime.disconnect();
    supabase.realtime.connect();
  } catch {
    /* realtime not connected */
  }
}
