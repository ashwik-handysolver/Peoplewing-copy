import { supabase } from "@/integrations/supabase/client";
import { cached, invalidate } from "@/lib/sessionCache";
import { getAppContext, invalidateAppContext } from "@/lib/dashboardData";

export interface MyProfileBits {
  full_name: string | null;
  avatar_url: string | null;
  is_active: boolean | null;
  can_create_goals: boolean | null;
  /** Used by the dashboard's leave allocation (pro-rated from joining). */
  joined_at: string | null;
}

const key = (userId: string) => `my-profile-bits:${userId}`;

/** One shared, deduped read of the signed-in user's own profile flags per tab. */
export function getMyProfileBits(userId: string): Promise<MyProfileBits | null> {
  return cached(
    key(userId),
    async () => {
      // Usually arrives with the app-context read the shell already makes.
      const ctx = await getAppContext(userId);
      if (ctx) return ctx.profile;
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, avatar_url, is_active, can_create_goals, joined_at")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as MyProfileBits | null) ?? null;
    },
    10 * 60 * 1000,
  );
}

/** Call after the member edits their own profile so every screen re-reads it. */
export function invalidateMyProfileBits(userId: string) {
  invalidate(key(userId));
  invalidateAppContext(userId);
}
