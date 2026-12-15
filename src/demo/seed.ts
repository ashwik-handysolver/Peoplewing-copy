// Demo data: a 4-person company, all dated in the current month. Every name,
// email and number is made up. buildSeed() runs on the first visit and again
// on the first visit of each new month, so the demo always shows "this month".
import type { Row } from "./db";

export const DEMO_PASSWORD = "demo1234";

const P = {
  admin: "00000000-0000-4000-a000-000000000001",
  hr: "00000000-0000-4000-a000-000000000002",
  manager: "00000000-0000-4000-a000-000000000003",
  ravi: "00000000-0000-4000-a000-000000000004",
};

// Profile photos: free-licence stock photos from Unsplash (unsplash.com/license),
// loaded from Unsplash when shown.
const photo = (id: string) => `https://images.unsplash.com/${id}?w=400&h=400&fit=crop&crop=faces&auto=format&q=80`;

const PEOPLE = [
  {
    id: P.admin, email: "admin@peoplewing.test", name: "Asha Verma", role: "admin", title: "Founder & CEO", joined: "2023-01-09", dob: "1988-11-14", emp: "PW001", dept: "Leadership",
    avatar: photo("photo-1758518729459-235dcaadc611"),
    bio: "Started PeopleWing to build a workplace people actually look forward to. 12 years in product and operations before that. Weekend trekker, chai over coffee, always up for a book recommendation.",
  },
  {
    id: P.hr, email: "hr@peoplewing.test", name: "Nisha Kapoor", role: "hr", title: "HR Executive", joined: "2023-06-12", dob: "1993-03-22", emp: "PW002", dept: "People",
    avatar: photo("photo-1768221677463-191fc4e15690"),
    bio: "Looks after hiring, onboarding and everything in between. Ask me about leave, payroll or the best momos near the office. Trained Kathak dancer and the organiser of every team celebration.",
  },
  {
    id: P.manager, email: "manager@peoplewing.test", name: "Vikram Rao", role: "manager", title: "Engineering Manager", joined: "2023-04-03", dob: "1981-12-02", emp: "PW003", dept: "Engineering",
    avatar: photo("photo-1742981365880-698cfb84492d"),
    bio: "Leads the engineering team and keeps the sprints honest. 18 years of building software, from banking systems to mobile apps. Cricket on Sundays, carnatic music on the commute.",
  },
  {
    id: P.ravi, email: "ravi@peoplewing.test", name: "Ravi Iyer", role: "employee", title: "Frontend Developer", joined: "2024-02-19", dob: "1996-07-30", emp: "PW004", dept: "Engineering",
    avatar: photo("photo-1649433658557-54cf58577c68"),
    bio: "Builds the screens you click on every day. React, TypeScript and a soft spot for smooth animations. From Kochi, loves filter coffee, football and taking apart old gadgets.",
  },
] as const;

export function demoAccounts() {
  return PEOPLE.map((p) => ({ id: p.id, email: p.email, name: p.name, role: p.role, title: p.title }));
}

// Small deterministic random numbers, so the data looks varied but is stable.
function rand(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (d: Date, h: number, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).toISOString();

let n = 0;
const id = (prefix: string) => `00000000-0000-4000-${prefix}-${String(++n).padStart(12, "0")}`;

export function buildSeed(): Record<string, Row[]> {
  n = 0;
  const now = new Date();
  const Y = now.getFullYear();
  const M = now.getMonth();
  const today = new Date(Y, M, now.getDate());
  const day = (d: number) => new Date(Y, M, d);
  const lastDay = new Date(Y, M + 1, 0).getDate();
  const todayN = today.getDate();
  // A day of this month relative to today, kept inside the month.
  const rel = (offset: number) => day(Math.min(lastDay, Math.max(1, todayN + offset)));
  const iso = (d: Date) => d.toISOString();
  const created = (daysAgo = 0) => iso(new Date(Math.max(day(1).getTime(), Date.now() - daysAgo * 86400000)));

  const t: Record<string, Row[]> = {};
  const add = (name: string, rows: Row[]) => (t[name] = [...(t[name] ?? []), ...rows]);

  /* ---------------------------------------------------- company setup -- */
  add("company_info", [{ id: id("c000"), name: "PeopleWing Demo Pvt Ltd", email: "hello@peoplewing.test", phone: "+91 124 000 0000", address: "Sector 44, Gurugram, Haryana", website: "https://peoplewing.test", logo_url: null, updated_at: created() }]);
  add("app_settings", [
    { key: "feathers_enabled", value: true, updated_at: created() },
    { key: "payslips_locked", value: false, updated_at: created() },
  ]);
  add("work_time_config", [{
    id: id("c000"), shift_start: "09:30", shift_end: "18:30", grace_period_minutes: 15, early_departure_minutes: 60,
    half_day_threshold_minutes: 240, overtime_after_minutes: 30, first_half_end: "13:30:00", second_half_start: "14:30:00",
    off_days: ["sunday", "saturday"], office_lat: 28.4595, office_lng: 77.0266, office_radius_meters: 150, updated_at: created(), updated_by: P.admin,
  }]);

  const deptIds: Record<string, string> = {};
  add("departments", ["Leadership", "People", "Engineering"].map((name) => {
    deptIds[name] = id("d000");
    return { id: deptIds[name], name, description: null, created_at: created(30) };
  }));

  const holidays: [string, string, string][] = [
    [`${Y}-01-26`, "Republic Day", "National"],
    [`${Y}-03-04`, "Holi", "Festival"],
    [`${Y}-08-15`, "Independence Day", "National"],
    [`${Y}-10-02`, "Gandhi Jayanti", "National"],
    [`${Y}-11-08`, "Diwali", "Festival"],
    [`${Y}-12-25`, "Christmas", "Festival"],
  ];
  // Make sure this month always has one holiday to show.
  if (!holidays.some(([d]) => d.slice(5, 7) === pad(M + 1))) holidays.push([ymd(rel(9)), "Company Foundation Day", "Company"]);
  add("holidays", holidays.map(([date, name, type]) => ({ id: id("e000"), date, name, type, created_by: P.hr, created_at: created(30) })));
  const holidaySet = new Set(holidays.map(([d]) => d));

  add("leave_types", [
    { name: "Annual", color: "#8B5CF6", max_days: 20, description: "Annual/vacation leave", is_paid: true },
    { name: "Sick", color: "#EF4444", max_days: 10, description: "Sick/medical leave", is_paid: true },
    { name: "Personal", color: "#F59E0B", max_days: 5, description: "Personal leave", is_paid: true },
    { name: "Leave Without Pay", color: "#64748B", max_days: 0, description: "Approved unpaid time off. Deducted from payroll without using a leave balance.", is_paid: false },
  ].map((lt) => ({ id: id("f000"), ...lt, is_active: true, accrual_frequency: "yearly", carry_forward: false, available_in_probation: true, distribution: "fixed", tenure_tiers: [], created_at: created(30) })));

  add("kpi_grade_bands", [
    ["A+", "Outstanding", 9, "#34d399", "#14b8a6", "#34d399", 50],
    ["A", "Exceeds Expectations", 7.5, "#38bdf8", "#6366f1", "#38bdf8", 30],
    ["B", "Meets Expectations", 6, "#a78bfa", "#e879f9", "#a78bfa", 20],
    ["C", "Needs Improvement", 4, "#fbbf24", "#f97316", "#fbbf24", 5],
    ["D", "Underperforming", 0, "#f43f5e", "#dc2626", "#fb7185", 0],
  ].map(([grade, label, min, from, to, text, points], i) => ({ id: id("f100"), grade, label, min_score: min, tone_from: from, tone_to: to, text_color: text, points, sort_order: i + 1, created_at: created(30), updated_at: created(30) })));

  /* ----------------------------------------------------------- people -- */
  add("profiles", PEOPLE.map((p) => ({
    id: p.id, email: p.email, full_name: p.name, designation: p.title, position: p.title, employee_id: p.emp,
    joined_at: p.joined, date_of_birth: p.dob, department_id: deptIds[p.dept], phone: `+91 90000 0${p.emp.slice(2)}`,
    city: "Gurugram", state: "Haryana", country: "India", pincode: "122003", address_line1: `${10 + Number(p.emp.slice(2))}, Palm Residency`, address_line2: "Sector 44",
    bio: p.bio, avatar_url: p.avatar, is_active: true, is_on_probation: false, can_create_goals: p.role === "admin" || p.role === "manager",
    bank_name: "HDFC Bank", bank_account_number: `5010000000${p.emp.slice(2)}`, bank_ifsc: "HDFC0000001", pan: `ABCDE1${p.emp.slice(2)}F`,
    uan_number: `1000000000${p.emp.slice(3)}`, pf_number: `HR/GGN/00${p.emp.slice(2)}`, esi_ip_number: null,
    notice_period_days: 30, last_working_day: null, resignation_date: null, exit_reason: null, probation_end_date: null,
    created_at: created(30), updated_at: created(30),
  })));
  add("user_roles", PEOPLE.flatMap((p) => [
    { id: id("a100"), user_id: p.id, role: "employee" },
    ...(p.role !== "employee" ? [{ id: id("a100"), user_id: p.id, role: p.role }] : []),
  ]));
  add("authorized_emails", PEOPLE.map((p) => ({ id: id("a200"), email: p.email, added_by: P.admin, created_at: created(30) })));
  add("wfh_allowances", [
    { id: id("a300"), user_id: P.manager, year: Y, days_allowed: 24, created_by: P.admin, used_override: null, used_override_at: null, created_at: created(30), updated_at: created(30) },
  ]);

  /* ------------------------------------------------------------ leave -- */
  const leaves: Row[] = [];
  const leave = (user: string, type: string, from: Date, to: Date, reason: string, status: string, opts: Row = {}) =>
    leaves.push({
      id: id("b100"), user_id: user, leave_type: type, start_date: ymd(from), end_date: ymd(to), reason, status,
      reviewed_by: status === "pending" ? null : P.hr, reviewed_at: status === "pending" ? null : created(2),
      is_half_day: false, half_day_period: null, created_at: created(5), ...opts,
    });
  // Working days only: weekends and holidays are skipped, and dates stay in this month.
  const isWorkday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !holidaySet.has(ymd(d));
  const work = (offset: number) => {
    const dir = offset < 0 ? -1 : 1;
    let d = rel(offset);
    for (let i = 0; i < 7 && !isWorkday(d); i++) {
      const next = new Date(Y, M, d.getDate() + dir);
      if (next.getMonth() !== M) break;
      d = next;
    }
    return d;
  };
  // The last of `days` consecutive working days starting at `from`.
  const through = (from: Date, days: number) => {
    let d = from;
    for (let left = days - 1; left > 0; ) {
      const next = new Date(Y, M, d.getDate() + 1);
      if (next.getMonth() !== M) break;
      d = next;
      if (isWorkday(d)) left--;
    }
    return d;
  };
  const ravisTrip = work(7);
  leave(P.ravi, "sick", work(-6), work(-6), "Fever and cold", "approved");
  leave(P.ravi, "annual", ravisTrip, through(ravisTrip, 2), "Family trip to Kochi", "pending");
  leave(P.manager, "annual", work(4), work(4), "Sister's wedding", "approved");
  leave(P.hr, "personal", work(-3), work(-3), "Bank work", "approved", { is_half_day: true, half_day_period: "first_half" });
  leave(P.manager, "personal", work(-9), work(-9), "House shifting", "rejected", { reviewed_by: P.admin });
  leave(P.ravi, "leave without pay", work(12), work(12), "Extra day for the trip", "pending");
  add("leave_requests", leaves);
  const onLeave = (user: string, d: Date) =>
    leaves.some((l) => l.user_id === user && l.status === "approved" && !l.is_half_day && String(l.start_date) <= ymd(d) && ymd(d) <= String(l.end_date));

  /* ------------------------------------------------------- attendance -- */
  const attendance: Row[] = [];
  for (let d = 1; d < todayN; d++) {
    const date = day(d);
    const dow = date.getDay();
    if (dow === 0 || dow === 6 || holidaySet.has(ymd(date))) continue;
    for (const p of PEOPLE) {
      if (onLeave(p.id, date)) continue;
      const r = rand(p.id + ymd(date));
      const late = r > 0.82; // about one day in six is late
      const inMin = late ? 50 + Math.floor(r * 40) : Math.floor(r * 40);
      const outMin = Math.floor(rand(ymd(date) + p.id) * 50);
      const wfh = p.id === P.manager && rand("wfh" + ymd(date)) > 0.75;
      attendance.push({
        id: id("b200"), user_id: p.id, clock_in: at(date, 9, 5 + inMin), clock_out: at(date, 18, 25 + outMin),
        is_wfh: wfh, status: "present", platform: "web", notes: null, distance_meters: wfh ? 8400 : p.id === P.manager ? 40 : null, created_at: at(date, 9, 5 + inMin),
      });
    }
  }
  // Today, if it's a working day: two people already in, nobody out yet.
  if (today.getDay() !== 0 && today.getDay() !== 6) {
    attendance.push(
      { id: id("b200"), user_id: P.manager, clock_in: at(today, 9, 12), clock_out: null, is_wfh: false, status: "present", platform: "web", notes: null, distance_meters: 35, created_at: at(today, 9, 12) },
      { id: id("b200"), user_id: P.hr, clock_in: at(today, 9, 41), clock_out: null, is_wfh: false, status: "present", platform: "mobile", notes: null, distance_meters: null, created_at: at(today, 9, 41) },
    );
  }
  add("attendance", attendance);
  const pastWorkday = attendance.find((a) => a.user_id === P.ravi);
  if (pastWorkday) {
    const d = new Date(String(pastWorkday.clock_in));
    add("attendance_correction_requests", [{
      id: id("b300"), user_id: P.ravi, attendance_id: pastWorkday.id, attendance_date: ymd(d), correction_type: "clock_out",
      proposed_time: at(d, 19, 15), reason: "Stayed late for the release but forgot to clock out on time", created_at: created(1),
    }]);
  }
  add("wfh_requests", [{ id: id("b400"), user_id: P.ravi, start_date: ymd(rel(2)), end_date: ymd(rel(2)), reason: "Internet technician visit at home", created_at: created(1), updated_at: created(1) }]);

  add("daily_energy", [
    { id: id("b500"), user_id: P.manager, energy_date: ymd(today), mood: "on_fire", created_at: at(today, 9, 13), updated_at: at(today, 9, 13) },
    { id: id("b500"), user_id: P.hr, energy_date: ymd(today), mood: "calm", created_at: at(today, 9, 42), updated_at: at(today, 9, 42) },
  ]);

  /* ---------------------------------------------- projects, goals, tasks -- */
  const proj = { web: id("c100"), app: id("c100"), hiring: id("c100") };
  add("projects", [
    { id: proj.web, name: "Website Revamp", color: "#8B5CF6", description: "New marketing website", created_by: P.admin, created_at: created(14), updated_at: created(14) },
    { id: proj.app, name: "Mobile App v2", color: "#10B981", description: "Second release of the app", created_by: P.manager, created_at: created(14), updated_at: created(14) },
    { id: proj.hiring, name: "Hiring Drive", color: "#F59E0B", description: "Hire two engineers this quarter", created_by: P.hr, created_at: created(14), updated_at: created(14) },
  ]);
  const goal = (title: string, assignee: string, by: string, project: string, due: Date, priority: string, status: string, est: number, extra: Row = {}) => ({
    id: id("c200"), title, description: null, assignee_id: assignee, created_by: by, project_id: project, due_date: ymd(due), priority, status,
    estimated_hours: est, consumed_hours: null, completed_at: null, created_at: created(10), updated_at: created(1), ...extra,
  });
  const goals = [
    goal("Build pricing page", P.ravi, P.manager, proj.web, rel(5), "high", "in_progress", 16, { description: "Responsive pricing page with FAQ" }),
    goal("Fix navbar on Safari", P.ravi, P.manager, proj.web, rel(-2), "medium", "completed", 4, { completed_at: created(3), consumed_hours: 3.5 }),
    goal("Onboarding screens in React Native", P.ravi, P.manager, proj.app, rel(11), "medium", "in_progress", 20),
    goal("Payments API review", P.manager, P.admin, proj.app, rel(7), "high", "in_progress", 10),
    goal("Sprint planning doc", P.manager, P.admin, proj.app, rel(-4), "low", "pending_approval", 3, { completed_at: created(4), consumed_hours: 4 }),
    goal("Shortlist frontend candidates", P.hr, P.admin, proj.hiring, rel(3), "high", "in_progress", 8),
    goal("Year-end party plan", P.hr, P.admin, proj.hiring, rel(-1), "medium", "not_completed", 6),
  ];
  add("goals", goals);
  add("focus_tasks", [
    { user_id: P.ravi, title: "Pricing cards component", due: rel(0), est: 3, goal: goals[0].id },
    { user_id: P.ravi, title: "FAQ accordion", due: rel(1), est: 2, goal: goals[0].id },
    { user_id: P.ravi, title: "Review PR #142", due: rel(-1), est: 1, done: 1.5 },
    { user_id: P.manager, title: "Webhook retry design", due: rel(0), est: 4, goal: goals[3].id },
    { user_id: P.hr, title: "Call 5 candidates", due: rel(0), est: 2, goal: goals[5].id },
  ].map((f) => ({
    id: id("c300"), user_id: f.user_id, title: f.title, due_date: ymd(f.due), estimated_hours: f.est, goal_id: f.goal ?? null,
    completed: !!f.done, completed_at: f.done ? created(1) : null, actual_hours: f.done ?? null, created_at: created(2), updated_at: created(1),
  })));

  // Team Focus lists only the people switched on in its settings.
  add("focus_hidden_users", PEOPLE.map((p) => ({ user_id: p.id, hidden_by: P.admin, created_at: created(10) })));

  /* -------------------------------------------------------- engagement -- */
  add("notifications", [
    ...PEOPLE.map((p) => ({ id: id("c400"), user_id: p.id, title: "Welcome to the PeopleWing demo", message: "All people and numbers here are made up.", type: "info", link: "/dashboard", is_read: false, created_at: created(0) })),
    { id: id("c400"), user_id: P.hr, title: "New leave request", message: "Ravi Iyer applied for annual leave.", type: "info", link: "/hr/leave-requests", is_read: false, created_at: created(1) },
    { id: id("c400"), user_id: P.ravi, title: "Leave approved", message: "Your sick leave was approved.", type: "success", link: "/my-leaves", is_read: true, created_at: created(5) },
  ]);

  const event1 = id("c500"), event2 = id("c500");
  add("events", [
    { id: event1, title: "Sprint planning", description: "Plan the next two weeks", start_at: at(rel(1), 11, 0), end_at: at(rel(1), 12, 0), created_by: P.manager, location_type: "f2f", venue: "Conference room B", meeting_link: null, visibility: "specific", reminder_minutes: 10, reminder_sent_at: null, created_at: created(3), updated_at: created(3) },
    { id: event2, title: "Year-end town hall", description: "Highlights of the year and plans for next year", start_at: at(rel(6), 16, 0), end_at: at(rel(6), 17, 0), created_by: P.admin, location_type: "virtual", venue: null, meeting_link: "https://meet.google.com/demo-town-hall", visibility: "all", reminder_minutes: 15, reminder_sent_at: null, created_at: created(3), updated_at: created(3) },
  ]);
  add("event_invitees", [
    { event_id: event1, user_id: P.ravi, created_at: created(3) },
    { event_id: event1, user_id: P.manager, created_at: created(3) },
    ...PEOPLE.map((p) => ({ event_id: event2, user_id: p.id, created_at: created(3) })),
  ]);

  add("playground_announcements", [{ id: id("c600"), title: "Team lunch on Friday", message: "Pizza at 1 pm in the cafeteria. Vegetarian options included.", emoji: "🍕", color: "amber", created_by: P.hr, created_at: created(2), updated_at: created(2) }]);
  const poll = id("c700");
  const opts = [id("c710"), id("c710"), id("c710")];
  add("playground_polls", [{ id: poll, question: "Where should the year-end party be?", created_by: P.hr, is_closed: false, closes_at: iso(rel(7)), show_results_before_close: true, created_at: created(2), updated_at: created(2) }]);
  add("playground_poll_options", ["Rooftop cafe", "Bowling alley", "Office terrace BBQ"].map((label, i) => ({ id: opts[i], poll_id: poll, label, position: i, created_at: created(2) })));
  add("playground_poll_votes", [
    { id: id("c720"), poll_id: poll, option_id: opts[0], user_id: P.manager, created_at: created(1) },
    { id: id("c720"), poll_id: poll, option_id: opts[2], user_id: P.admin, created_at: created(1) },
  ]);
  add("playground_team_goals", [{ id: id("c730"), title: "Ship the new website", description: "Everyone pitches in for launch week", progress: 60, reward: "Team dinner", target_date: ymd(rel(10)), is_complete: false, created_by: P.admin, created_at: created(5), updated_at: created(1) }]);

  const rewards = [
    { id: id("c800"), title: "Extra half-day off", description: "Redeem for one extra half-day of leave", cost: 50, emoji: "🌴", accent: "emerald", quantity_total: 10 },
    { id: id("c800"), title: "Coffee voucher", description: "One coffee on the company", cost: 10, emoji: "☕", accent: "amber", quantity_total: 50 },
    { id: id("c800"), title: "Company hoodie", description: "PeopleWing hoodie in your size", cost: 30, emoji: "🧥", accent: "violet", quantity_total: 15 },
  ];
  add("feather_rewards", rewards.map((r) => ({ ...r, is_active: true, quantity_redeemed: r.cost === 10 ? 1 : 0, created_by: P.admin, created_at: created(10), updated_at: created(10) })));
  add("feather_redemptions", [{ id: id("c810"), reward_id: rewards[1].id, user_id: P.ravi, cost_at_redemption: 10, status: "owned", swap_note: null, swapped_at: null, created_at: created(2), updated_at: created(2) }]);

  /* -------------------------------------- reviews, KPIs and report cards -- */
  const group = id("d100");
  add("feedback_groups", [{ id: group, name: "Core team", description: "Everyone", created_by: P.hr, created_at: created(10) }]);
  add("feedback_group_members", PEOPLE.map((p) => ({ id: id("d110"), group_id: group, user_id: p.id, created_at: created(10) })));
  const review = id("d120");
  add("feedback_reviews", [{ id: review, group_id: group, title: `${now.toLocaleString("en", { month: "long" })} self review`, description: "A short reflection on your month", form_url: "https://forms.gle/demo-self-review", frequency: "monthly", review_type: "self", start_date: ymd(day(1)), end_date: ymd(day(lastDay)), created_by: P.hr, created_at: created(10) }]);
  add("feedback_assignments", PEOPLE.map((p) => ({ id: id("d130"), review_id: review, assignee_id: p.id, subject_id: p.id, is_completed: p.id === P.manager, completed_at: p.id === P.manager ? created(1) : null, created_at: created(10) })));

  const cycle = id("d200");
  add("kpi_cycles", [{ id: cycle, name: `${now.toLocaleString("en", { month: "long" })} ${Y}`, period_type: "monthly", group_id: group, start_date: ymd(day(1)), end_date: ymd(day(lastDay)), status: "draft", published_at: null, created_by: P.admin, created_at: created(10), updated_at: created(10) }]);
  const kraDelivery = id("d210"), kraTeam = id("d210");
  add("kras", [
    { id: kraDelivery, cycle_id: cycle, title: "Delivery", description: "Shipping planned work on time", weight: 60, sort_order: 0, created_at: created(10) },
    { id: kraTeam, cycle_id: cycle, title: "Teamwork", description: "Helping others and communicating well", weight: 40, sort_order: 1, created_at: created(10) },
  ]);
  const kpis = [
    { id: id("d220"), kra_id: kraDelivery, title: "Goals completed on time", weight: 35, sort_order: 0 },
    { id: id("d220"), kra_id: kraDelivery, title: "Quality of work", weight: 25, sort_order: 1 },
    { id: id("d220"), kra_id: kraTeam, title: "Collaboration", weight: 20, sort_order: 0 },
    { id: id("d220"), kra_id: kraTeam, title: "Communication", weight: 20, sort_order: 1 },
  ];
  add("kpis", kpis.map((k) => ({ ...k, description: null, created_at: created(10) })));
  add("kpi_ratings", [P.ravi, P.manager].flatMap((u) => kpis.map((k, i) => ({
    id: id("d230"), cycle_id: cycle, kpi_id: k.id, user_id: u, score: u === P.ravi ? [8, 9, 7, 8][i] : [9, 8, 9, 8][i],
    feedback: null, rated_by: P.admin, created_at: created(1), updated_at: created(1),
  }))));
  add("kpi_overall_feedback", [{ id: id("d240"), cycle_id: cycle, user_id: P.ravi, feedback: "Great progress on the website. Keep pull requests smaller.", rated_by: P.manager, created_at: created(1), updated_at: created(1) }]);
  add("user_feathers", [
    { id: id("d250"), user_id: P.ravi, cycle_id: null, points: 60, grade: "A", reason: "Last cycle's report card", created_at: created(12) },
    { id: id("d250"), user_id: P.manager, cycle_id: null, points: 80, grade: "A+", reason: "Last cycle's report card", created_at: created(12) },
    { id: id("d250"), user_id: P.hr, cycle_id: null, points: 40, grade: "B", reason: "Last cycle's report card", created_at: created(12) },
  ]);

  /* ------------------------------------------------------- onboarding -- */
  const tpl = id("d300");
  const tplTasks = ["Sign offer letter", "Submit ID and bank details", "Set up laptop and email", "Meet your buddy", "Read the company handbook"];
  add("onboarding_templates", [{ id: tpl, name: "New joiner checklist", description: "First week essentials", created_by: P.hr, created_at: created(20), updated_at: created(20) }]);
  add("onboarding_template_tasks", tplTasks.map((title, i) => ({ id: id("d310"), template_id: tpl, title, description: null, sort_order: i, created_at: created(20) })));
  const asg = id("d320");
  add("onboarding_assignments", [{ id: asg, user_id: P.ravi, template_id: tpl, template_name: "New joiner checklist", assigned_by: P.hr, assigned_at: created(8), completed_at: null, created_at: created(8) }]);
  add("onboarding_assignment_tasks", tplTasks.map((title, i) => ({ id: id("d330"), assignment_id: asg, title, description: null, sort_order: i, is_completed: i < 3, completed_at: i < 3 ? created(6 - i) : null })));

  /* -------------------------------------------------- payroll & money -- */
  const comp = (name: string, type: string, calc: string, value: number, sort: number) => ({ id: id("d400"), name, type, calc_type: calc, default_value: value, is_monthly_input: false, is_active: true, sort_order: sort, created_at: created(30) });
  const components = [
    comp("Basic", "earning", "fixed", 0, 0),
    comp("HRA", "earning", "percent_of_basic", 40, 1),
    comp("Special Allowance", "earning", "fixed", 0, 2),
    comp("Provident Fund", "deduction", "percent_of_basic", 12, 3),
    comp("Professional Tax", "deduction", "fixed", 200, 4),
  ];
  add("salary_components", components);
  const pay: Record<string, [number, number]> = { [P.admin]: [120000, 52000], [P.hr]: [35000, 12000], [P.manager]: [80000, 30000], [P.ravi]: [45000, 15000] };
  for (const p of PEOPLE) {
    const [basic, special] = pay[p.id];
    const sid = id("d410");
    add("salary_structures", [{ id: sid, user_id: p.id, gross_salary: basic + basic * 0.4 + special, effective_from: p.joined, created_at: created(30), updated_at: created(30) }]);
    add("salary_structure_components", [
      { id: id("d420"), structure_id: sid, component_id: components[0].id, value: basic },
      { id: id("d420"), structure_id: sid, component_id: components[1].id, value: 40 },
      { id: id("d420"), structure_id: sid, component_id: components[2].id, value: special },
      { id: id("d420"), structure_id: sid, component_id: components[3].id, value: 12 },
      { id: id("d420"), structure_id: sid, component_id: components[4].id, value: 200 },
    ]);
  }
  add("appraisals", [{ id: id("d430"), user_id: P.ravi, effective_date: ymd(day(1)), previous_designation: "Junior Frontend Developer", new_designation: "Frontend Developer", current_fixed: 52000, current_variable: 0, new_fixed: 60000, new_variable: 0, fixed_increment_type: "percent", fixed_increment_value: 15.4, variable_increment_type: "percent", variable_increment_value: 0, notes: "Promotion after strong year", created_by: P.admin, created_at: created(10), updated_at: created(10) }]);

  const cats = [id("d500"), id("d500"), id("d500")];
  add("reimbursement_categories", ["Travel", "Meals", "Internet"].map((name, i) => ({ id: cats[i], name, is_active: true, created_at: created(30) })));
  add("reimbursements", [
    { id: id("d510"), user_id: P.ravi, title: "Cab to client office", amount: 640, category_id: cats[0], expense_date: ymd(rel(-5)), status: "pending", notes: null, files: [], reviewed_by: null, reviewed_at: null, created_at: created(4), updated_at: created(4) },
    { id: id("d510"), user_id: P.ravi, title: "Home internet", amount: 999, category_id: cats[2], expense_date: ymd(rel(-8)), status: "approved", notes: null, files: [], reviewed_by: P.hr, reviewed_at: created(3), created_at: created(7), updated_at: created(3) },
    { id: id("d510"), user_id: P.manager, title: "Team lunch", amount: 2450, category_id: cats[1], expense_date: ymd(rel(-2)), status: "pending", notes: "Sprint demo celebration", files: [], reviewed_by: null, reviewed_at: null, created_at: created(2), updated_at: created(2) },
  ]);

  /* ------------------------------------------------------------ docket -- */
  add("docket_items", [
    { id: id("d600"), title: "Employee handbook", description: "Policies, benefits and how we work", item_type: "document", category: "Policies", drive_url: "https://drive.google.com/demo-handbook", thumbnail_url: null, is_active: true, sort_order: 0, created_by: P.hr, created_at: created(20), updated_at: created(20) },
    { id: id("d600"), title: "Leave policy", description: "Leave types, balances and approvals", item_type: "document", category: "Policies", drive_url: "https://drive.google.com/demo-leave-policy", thumbnail_url: null, is_active: true, sort_order: 1, created_by: P.hr, created_at: created(20), updated_at: created(20) },
  ]);
  add("feature_requests", [{ id: id("d700"), user_id: P.ravi, app_name: "PeopleWing", feature: "Dark mode for payslip PDF", description: "Easier to read at night", priority: "low", status: "pending", created_at: created(3), updated_at: created(3) }]);

  return t;
}
