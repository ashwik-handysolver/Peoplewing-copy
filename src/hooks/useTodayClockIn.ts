import { useEffect, useState } from "react";
import { getTodayAttendance } from "@/lib/todayAttendance";

// Cross-tab sync without a Supabase Realtime channel: the tab that clocks in
// broadcasts to every other open tab of the same browser. Zero DB load.
const BC_NAME = "pw-attendance-sync";

/** Returns whether the user has clocked in at least once today (local time). */
export function useTodayClockIn(userId: string | undefined | null) {
  const [clockedIn, setClockedIn] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!userId) {
      setClockedIn(false);
      setLoaded(false);
      return;
    }
    let cancelled = false;

    // Shares the dashboard's read of today's rows instead of sending its own.
    const check = async () => {
      let rows: unknown[] = [];
      try {
        rows = await getTodayAttendance(userId);
      } catch { /* treated as not clocked in, as before */ }
      if (cancelled) return;
      setClockedIn(rows.length > 0);
      setLoaded(true);
    };

    check();

    const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(BC_NAME) : null;

    const onLocalClockIn = () => {
      if (cancelled) return;
      setClockedIn(true);
      setLoaded(true);
      // Tell other open tabs so they update without a Realtime channel.
      bc?.postMessage({ type: "clocked-in" });
    };
    const onCrossTab = (e: MessageEvent) => {
      if (cancelled || (e.data as any)?.type !== "clocked-in") return;
      setClockedIn(true);
      setLoaded(true);
    };
    window.addEventListener("pw:clocked-in", onLocalClockIn);
    bc?.addEventListener("message", onCrossTab);

    return () => {
      cancelled = true;
      window.removeEventListener("pw:clocked-in", onLocalClockIn);
      bc?.removeEventListener("message", onCrossTab);
      bc?.close();
    };
  }, [userId]);

  return { clockedIn, loaded };
}
