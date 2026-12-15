import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { EnergyMood, todayDateString } from "@/lib/energy";
import { getAppContext, invalidateAppContext } from "@/lib/dashboardData";

// Cross-tab sync without a Supabase Realtime channel: the tab that picks a
// mood broadcasts to every other open tab of the same browser. Zero DB load.
const BC_NAME = "pw-energy-sync";
const EVENT_NAME = "pw:energy-changed";

/** Notify the app (and other tabs) that today's energy changed. */
export function broadcastEnergyChange(mood: EnergyMood | null) {
  // The shared app-context copy still holds the previous mood.
  invalidateAppContext();
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { mood } }));
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel(BC_NAME);
    bc.postMessage({ type: "energy-changed", mood });
    bc.close();
  }
}

/** Reads the current user's energy for today; updates via local/cross-tab events. */
export function useTodayEnergy(userId: string | undefined | null) {
  const [mood, setMood] = useState<EnergyMood | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const today = todayDateString();

    // Usually arrives with the app-context read the shell already makes.
    const readMood = async (): Promise<EnergyMood | null> => {
      const ctx = await getAppContext(userId);
      if (ctx) return (ctx.energy_mood as EnergyMood) ?? null;
      const { data } = await supabase
        .from("daily_energy" as any)
        .select("mood")
        .eq("user_id", userId)
        .eq("energy_date", today)
        .maybeSingle();
      return ((data as any)?.mood as EnergyMood) ?? null;
    };
    readMood().then((m) => {
      if (cancelled) return;
      setMood(m);
      setLoaded(true);
    }, () => { /* left unloaded: the mood prompt waits for a confirmed read */ });

    const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(BC_NAME) : null;

    const apply = (next: EnergyMood | null) => {
      if (!cancelled) setMood(next);
    };
    const onLocal = (e: Event) => apply((e as CustomEvent).detail?.mood ?? null);
    const onCrossTab = (e: MessageEvent) => {
      if ((e.data as any)?.type === "energy-changed") apply((e.data as any).mood ?? null);
    };
    window.addEventListener(EVENT_NAME, onLocal);
    bc?.addEventListener("message", onCrossTab);

    return () => {
      cancelled = true;
      window.removeEventListener(EVENT_NAME, onLocal);
      bc?.removeEventListener("message", onCrossTab);
      bc?.close();
    };
  }, [userId]);

  return { mood, loaded, setMood };
}

/** Subscribes to the energy map for a set of users for today (loaded on mount and window focus). */
export function useTeamEnergy(userIds: string[]) {
  const [map, setMap] = useState<Record<string, EnergyMood>>({});
  // Stable key so reads are not re-run every
  // time the parent re-renders with a new array instance.
  const key = [...userIds].sort().join(",");

  useEffect(() => {
    if (userIds.length === 0) {
      setMap({});
      return;
    }
    let cancelled = false;

    // On-demand reads (mount + window focus) instead of a Realtime channel,
    // so team mood check-ins don't add replication load during the morning rush.
    let last = 0;
    const load = () => {
      const now = Date.now();
      if (now - last < 30_000) return;
      last = now;
      supabase
        .from("daily_energy" as any)
        .select("user_id, mood")
        .in("user_id", userIds)
        .eq("energy_date", todayDateString())
        .then(({ data, error }) => {
          if (cancelled || error) return;
          const next: Record<string, EnergyMood> = {};
          ((data as any[]) || []).forEach((r) => (next[r.user_id] = r.mood));
          setMap(next);
        });
    };
    load();
    const onFocus = () => load();
    const onVis = () => document.visibilityState === "visible" && load();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return map;
}
