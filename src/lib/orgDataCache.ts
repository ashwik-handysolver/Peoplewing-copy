import { supabase } from "@/integrations/supabase/client";
import { cached, invalidate } from "@/lib/sessionCache";
import { companySettingsCached, invalidateCompanySettings } from "@/lib/companySettingsCache";
import { dashboardRequest } from "@/lib/dashboardRequest";

const LONG_TTL = 10 * 60 * 1000;
const MEDIUM_TTL = 3 * 60 * 1000;
// Leave types drive balance math — must refresh quickly after admin edits.
const LEAVE_TYPES_TTL = 20 * 1000;

function getISTDateKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getISTDayBounds(dateKey: string) {
  return {
    start: new Date(`${dateKey}T00:00:00+05:30`).toISOString(),
    end: new Date(`${dateKey}T23:59:59.999+05:30`).toISOString(),
  };
}

export const orgCacheKeys = {
  activeLeaveTypes: "org:leave_types:active",
  allLeaveTypes: "org:leave_types:all",
  workTimeConfig: "org:work_time_config",
  holidaysAll: "org:holidays:all",
  activeProfiles: "org:profiles:active-basic",
  todayWfhUserIds: "org:attendance:today-wfh-user-ids",
};

export function getActiveLeaveTypes() {
  return cached(
    orgCacheKeys.activeLeaveTypes,
    async () => {
      const { data } = await dashboardRequest<any>(() => (supabase as any)
        .from("leave_types")
        .select("*")
        .eq("is_active", true)
        .order("created_at"));
      return data || [];
    },
    LEAVE_TYPES_TTL,
  );
}

export function getAllLeaveTypes() {
  return cached(
    orgCacheKeys.allLeaveTypes,
    async () => {
      const { data } = await dashboardRequest<any>(() => (supabase as any).from("leave_types").select("*").order("created_at"));
      return data || [];
    },
    LEAVE_TYPES_TTL,
  );
}

export function getWorkTimeConfig<T = any>(_columns = "*", fresh = false) {
  const load = async () => {
    const { data } = await dashboardRequest(() => supabase.from("work_time_config").select("*").limit(1).maybeSingle());
    if (!data) throw new Error("Company settings unavailable");
    return data as T;
  };
  // One shared config entry regardless of the caller's requested fields.
  return fresh ? load() : companySettingsCached(orgCacheKeys.workTimeConfig, load, LONG_TTL);
}

export function getHolidaysAll() {
  return companySettingsCached(
    orgCacheKeys.holidaysAll,
    async () => {
      const { data } = await dashboardRequest(() => supabase.from("holidays").select("*").order("date", { ascending: true }));
      return data || [];
    },
    LONG_TTL,
  );
}

export function getActiveProfilesBasic() {
  return cached(
    orgCacheKeys.activeProfiles,
    async () => {
      const { data } = await dashboardRequest(() => supabase
        .from("profiles")
        .select("id, full_name, date_of_birth, joined_at, avatar_url, position, is_active")
        .eq("is_active", true));
      return data || [];
    },
    MEDIUM_TTL,
  );
}

export interface MonthBirthday {
  id: string;
  full_name: string | null;
  birth_day: number;
}

/**
 * Active members whose birthday falls in `month` (1-12). Reads only that
 * month's rows through `get_birthdays_in_month`; until that database function
 * is deployed, falls back to filtering the shared active-profiles list.
 */
export function getBirthdaysInMonth(month: number) {
  return cached(
    `${orgCacheKeys.activeProfiles}:birthdays:${month}`,
    async () => {
      try {
        // Not in the generated types until the migration is applied.
        const client = supabase as unknown as {
          rpc: (fn: string, args: { _month: number }) => PromiseLike<{ data: MonthBirthday[] | null; error: unknown }>;
        };
        const { data } = await dashboardRequest(() => client.rpc("get_birthdays_in_month", { _month: month }));
        return data || [];
      } catch (error) {
        // PGRST202: the function does not exist yet (migration not applied).
        if ((error as { code?: string })?.code !== "PGRST202") throw error;
        const profiles = await getActiveProfilesBasic();
        type BasicProfile = { id: string; full_name: string | null; date_of_birth: string | null };
        return (profiles as BasicProfile[]).flatMap((p) => {
          if (!p.date_of_birth) return [];
          const dob = new Date(p.date_of_birth + "T00:00:00");
          return dob.getMonth() + 1 === month
            ? [{ id: p.id, full_name: p.full_name, birth_day: dob.getDate() }]
            : [];
        }) as MonthBirthday[];
      }
    },
    MEDIUM_TTL,
  );
}

export function getTodayWfhUserIds() {
  const todayKey = getISTDateKey();
  return cached(
    `${orgCacheKeys.todayWfhUserIds}:${todayKey}`,
    async () => {
      const { data, error } = await dashboardRequest(() => supabase.rpc("get_today_wfh_user_ids"));
      if (error) throw error;
      return (data || []) as { user_id: string }[];
    },
    60 * 1000,
  );
}

export function invalidateOrgCache(scope?: "leave_types" | "work_time" | "holidays" | "profiles") {
  if (!scope) {
    invalidate("org:");
    invalidateCompanySettings();
    return;
  }
  if (scope === "leave_types") invalidate("org:leave_types");
  if (scope === "work_time") { invalidate("org:work_time_config"); invalidateCompanySettings(orgCacheKeys.workTimeConfig); }
  if (scope === "holidays") { invalidate("org:holidays"); invalidateCompanySettings("org:holidays"); }
  if (scope === "profiles") invalidate("org:profiles");
}