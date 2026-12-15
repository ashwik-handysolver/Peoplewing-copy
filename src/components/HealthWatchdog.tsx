import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { probeSupabase, realtimeIsHealthy, recoverSupabase } from "@/lib/supabaseHealth";
import { BACKEND_FAILURE_EVENT } from "@/lib/dashboardRequest";

const CHECK_COOLDOWN_MS = 5 * 60_000;
const FAILURES_BEFORE_RECOVERY = 2;

/**
 * Background watchdog: quietly probes the backend, and when it looks
 * unhealthy performs one Realtime reconnect instead of forcing a reload or
 * rotating the auth token.
 */
const HealthWatchdog = () => {
  const failuresRef = useRef(0);
  const runningRef = useRef(false);
  const lastCheckRef = useRef(0);
  const [recovering, setRecovering] = useState(false);
  const [degraded, setDegraded] = useState(false);

  const runRecovery = useCallback(async () => {
    setRecovering(true);
    try {
      await recoverSupabase();
      const ok = await probeSupabase();
      if (ok) {
        failuresRef.current = 0;
        setDegraded(false);
      }
    } finally {
      setRecovering(false);
    }
  }, []);

  const check = useCallback(async (force = false) => {
    if (runningRef.current || document.visibilityState === "hidden") return;
    const now = Date.now();
    if (!force && now - lastCheckRef.current < CHECK_COOLDOWN_MS) return;
    runningRef.current = true;
    lastCheckRef.current = now;
    try {
      const apiOk = await probeSupabase();
      if (apiOk) {
        failuresRef.current = 0;
        setDegraded(false);
        // Realtime channel state never marks the app degraded; at most one
        // quiet reconnect per cooldown window if a channel errored.
        if (!realtimeIsHealthy()) await recoverSupabase();
        return;
      }
      failuresRef.current += 1;
      if (failuresRef.current >= FAILURES_BEFORE_RECOVERY) {
        setDegraded(true);
        await runRecovery();
      }
    } finally {
      runningRef.current = false;
    }
  }, [runRecovery]);

  useEffect(() => {
    // No probe on app open or tab focus: on a memory-constrained database
    // every request counts. Probe only once a real read has failed (cooldown
    // still applies), or when the browser comes back online.
    const onReadFailed = () => void check();
    const onVisible = () => {
      // Realtime state is local; checking it sends nothing to the database.
      if (document.visibilityState === "visible" && !realtimeIsHealthy()) void recoverSupabase();
    };
    const onOnline = () => {
      failuresRef.current = FAILURES_BEFORE_RECOVERY;
      void check(true);
    };
    window.addEventListener(BACKEND_FAILURE_EVENT, onReadFailed);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener(BACKEND_FAILURE_EVENT, onReadFailed);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [check]);

  if (!degraded) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-[60] -translate-x-1/2 px-4">
      <div className="flex items-center gap-2 rounded-full border border-border/60 bg-card/80 px-4 py-2 text-xs text-muted-foreground shadow-lg backdrop-blur-xl">
        {recovering ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
        )}
        <span>
          {recovering ? "Reconnecting to the server..." : "Connection unstable, retrying shortly"}
        </span>
      </div>
    </div>
  );
};

export default HealthWatchdog;
