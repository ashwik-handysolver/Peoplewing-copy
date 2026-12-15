import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { cached, invalidate } from "@/lib/sessionCache";
import { dashboardRequest } from "@/lib/dashboardRequest";
import { getAppContext, invalidateAppContext } from "@/lib/dashboardData";
import type { TodayAttendanceRow } from "@/lib/dashboardCore";

// One shared read of the signed-in member's attendance for today. The app
// shell (mood prompt) and the dashboard (clock card) both need it on the same
// load; it normally arrives with the shared app-context read. Clock-in always
// passes `fresh` so it re-verifies against the server with a direct read.

const TTL_MS = 30 * 1000;
const PREFIX = "today-attendance:";

function localDay() {
  const d = new Date();
  return {
    key: format(d, "yyyy-MM-dd"),
    start: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).toISOString(),
    end: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString(),
  };
}

const cacheKey = (userId: string, day: string) => `${PREFIX}${userId}:${day}`;

async function readDirect(userId: string, start: string, end: string) {
  const { data } = await dashboardRequest(() => supabase
    .from("attendance")
    .select("id, clock_in, clock_out, is_wfh, distance_meters")
    .eq("user_id", userId)
    .gte("clock_in", start)
    .lte("clock_in", end));
  return (data || []) as TodayAttendanceRow[];
}

export function getTodayAttendance(userId: string, fresh = false): Promise<TodayAttendanceRow[]> {
  const { key, start, end } = localDay();
  if (fresh) {
    // Server truth for clock-in; also refresh the shared copy.
    invalidate(cacheKey(userId, key));
    invalidateAppContext(userId);
    return cached(cacheKey(userId, key), () => readDirect(userId, start, end), TTL_MS);
  }
  return cached(cacheKey(userId, key), async () => {
    const ctx = await getAppContext(userId);
    return ctx ? ctx.today_attendance : readDirect(userId, start, end);
  }, TTL_MS);
}

/** Drop the shared copy after this member's own clock-in or clock-out. */
export function invalidateTodayAttendance(userId: string) {
  invalidate(`${PREFIX}${userId}:`);
  invalidateAppContext(userId);
}
