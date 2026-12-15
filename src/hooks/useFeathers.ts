import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/sessionCache";

export interface FeatherEntry {
  id: string;
  user_id: string;
  cycle_id: string | null;
  points: number;
  grade: string | null;
  reason: string | null;
  created_at: string;
}

export function useFeathers(userId?: string) {
  const [entries, setEntries] = useState<FeatherEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!userId) { setLoading(false); return; }
    const list = await cached(
      `feathers:${userId}`,
      async () => {
        const { data } = await supabase
          .from("user_feathers" as any)
          .select("id,user_id,cycle_id,points,grade,reason,created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        return ((data as any) || []) as FeatherEntry[];
      },
      60 * 1000,
    ).catch(() => [] as FeatherEntry[]);
    setEntries(list);
    setTotal(list.reduce((s, e) => s + (Number(e.points) || 0), 0));
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return { entries, total, loading, reload: load };
}

export function useFeathersEnabled() {
  const [enabled, setEnabled] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      const v = await cached(
        "settings:feathers_enabled",
        async () => {
          const { data } = await supabase.from("app_settings" as any).select("value").eq("key", "feathers_enabled").maybeSingle();
          return (data as any)?.value;
        },
        5 * 60 * 1000,
      ).catch(() => false);
      setEnabled(v === true || v === "true");
      setLoaded(true);
    })();
  }, []);
  return { enabled, loaded, setEnabled };
}
