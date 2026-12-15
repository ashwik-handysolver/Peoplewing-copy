// Database functions the app calls with supabase.rpc(), rebuilt for the demo
// database. Any function not listed answers "not deployed" (PGRST202); the app
// then falls back to its ordinary table reads, which the demo handles.
import { localDate, Row, save, table, withDefaults } from "./db";
import { currentUserId } from "./client";

type Result = { data: unknown; error: unknown; status: number; statusText: string };

const ok = (data: unknown): Result => ({ data, error: null, status: 200, statusText: "OK" });
const fail = (message: string, code = "P0001"): Result => ({ data: null, error: { message, code, details: null, hint: null }, status: 400, statusText: "Error" });

function hasRole(uid: unknown, role: string) {
  return table("user_roles").some((r) => r.user_id === uid && r.role === role);
}

function notify(userId: unknown, title: string, message: string, type: string, link: string) {
  table("notifications").push(withDefaults("notifications", { user_id: userId, title, message, type, link }));
}

function featherBalance(uid: unknown) {
  const earned = table("user_feathers").filter((f) => f.user_id === uid).reduce((s, f) => s + Number(f.points || 0), 0);
  const spent = table("feather_redemptions").filter((f) => f.user_id === uid).reduce((s, f) => s + Number(f.cost_at_redemption || 0), 0);
  return earned - spent;
}

const fns: Record<string, (args: Row) => Result> = {
  is_email_authorized: ({ _email }) =>
    ok(table("authorized_emails").some((e) => String(e.email).toLowerCase() === String(_email).trim().toLowerCase())),

  has_role: ({ _user_id, _role }) => ok(hasRole(_user_id, String(_role))),

  can_create_goals: ({ _user_id }) =>
    ok(hasRole(_user_id, "admin") || hasRole(_user_id, "manager") || !!table("profiles").find((p) => p.id === _user_id)?.can_create_goals),

  get_today_wfh_user_ids: () => {
    const today = localDate(new Date());
    const ids = new Set(table("attendance").filter((a) => a.is_wfh && localDate(new Date(String(a.clock_in))) === today).map((a) => a.user_id));
    return ok([...ids].map((user_id) => ({ user_id })));
  },

  get_birthdays_in_month: ({ _month }) =>
    ok(
      table("profiles")
        .filter((p) => p.is_active !== false && p.date_of_birth && Number(String(p.date_of_birth).slice(5, 7)) === Number(_month))
        .map((p) => ({ id: p.id, full_name: p.full_name, avatar_url: p.avatar_url, date_of_birth: p.date_of_birth, birth_day: Number(String(p.date_of_birth).slice(8, 10)) })),
    ),

  get_feather_balance: ({ _user_id }) => ok(featherBalance(_user_id)),

  redeem_feather_reward: ({ _reward_id }) => {
    const uid = currentUserId();
    if (!uid) return fail("Not authenticated");
    const reward = table("feather_rewards").find((r) => r.id === _reward_id);
    if (!reward) return fail("Reward not found");
    if (!reward.is_active) return fail("Reward is not active");
    if (Number(reward.quantity_redeemed || 0) >= Number(reward.quantity_total || 0)) return fail("Reward is out of stock");
    const balance = featherBalance(uid);
    if (balance < Number(reward.cost)) return fail(`Not enough feathers (need ${reward.cost}, have ${balance})`);
    const row = withDefaults("feather_redemptions", { reward_id: reward.id, user_id: uid, cost_at_redemption: reward.cost });
    table("feather_redemptions").push(row);
    reward.quantity_redeemed = Number(reward.quantity_redeemed || 0) + 1;
    save();
    return ok(row.id);
  },

  swap_feather_redemption: ({ _redemption_id, _note }) => {
    const uid = currentUserId();
    const r = table("feather_redemptions").find((x) => x.id === _redemption_id);
    if (!r) return fail("Card not found");
    if (r.user_id !== uid) return fail("Not your card");
    if (r.status === "swapped") return fail("Already swapped");
    Object.assign(r, { status: "swapped", swapped_at: new Date().toISOString(), swap_note: _note ?? null });
    const who = table("profiles").find((p) => p.id === uid)?.full_name ?? "A team member";
    const title = table("feather_rewards").find((x) => x.id === r.reward_id)?.title ?? "a reward";
    for (const a of table("user_roles").filter((x) => x.role === "admin" || x.role === "manager")) {
      if (a.user_id !== uid) notify(a.user_id, "Feather reward swap 🪶", `${who} swapped "${title}"${_note ? ` — ${_note}` : ""}`, "info", "/hr/feather-store");
    }
    save();
    return ok(null);
  },

  resolve_attendance_correction: ({ _id, _approved }) => {
    const uid = currentUserId();
    if (!(hasRole(uid, "admin") || hasRole(uid, "hr") || hasRole(uid, "manager"))) return fail("Not allowed");
    const list = table("attendance_correction_requests");
    const i = list.findIndex((r) => r.id === _id);
    if (i < 0) return fail("Request not found");
    const req = list[i];
    const kind = req.correction_type === "clock_in" ? "login" : "logout";
    const day = new Date(String(req.attendance_date)).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    notify(
      req.user_id,
      _approved ? "Attendance Corrected" : "Correction Request Declined",
      _approved ? `Your ${kind} correction for ${day} has been done.` : `Your ${kind} correction for ${day} was not approved.`,
      _approved ? "success" : "warning",
      "/attendance",
    );
    list.splice(i, 1);
    save();
    return ok(null);
  },

  create_notification: ({ _user_id, _title, _message, _type, _link }) => {
    notify(_user_id, String(_title), String(_message), String(_type ?? "info"), String(_link ?? ""));
    save();
    return ok(null);
  },
};

export function rpc(fn: string, args: Row) {
  const run = (): Result => {
    const f = fns[fn];
    if (!f) return { data: null, error: { message: `Could not find the function public.${fn}`, code: "PGRST202", details: null, hint: null }, status: 404, statusText: "Not Found" };
    try {
      return f(args);
    } catch (e) {
      return fail((e as Error).message);
    }
  };
  const p = new Promise<Result>((resolve) => setTimeout(() => resolve(run()), 40));
  return Object.assign(p, {
    abortSignal: () => p,
    single: () => p,
    maybeSingle: () => p,
  });
}
