export interface TeamPulseProfile {
  id: string;
  full_name?: string | null;
  avatar_url?: string | null;
  date_of_birth?: string | null;
}

export interface TeamPulseLeave {
  user_id: string;
  leave_type?: string | null;
  is_half_day?: boolean | null;
  half_day_period?: string | null;
}

export interface TeamPulsePerson {
  id: string;
  name: string;
  avatar_url?: string;
}

export interface TeamPulseLeavePerson extends TeamPulsePerson {
  leave_type?: string;
  isHalf?: boolean;
  halfDayPeriod?: "first_half" | "second_half";
}

export interface TeamDayPulseData {
  birthdays: TeamPulsePerson[];
  onLeave: TeamPulseLeavePerson[];
  wfh: TeamPulsePerson[];
}

function isBirthday(dateOfBirth: string, today: Date) {
  const parts = dateOfBirth.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return false;
  return parts[1] === today.getMonth() + 1 && parts[2] === today.getDate();
}

function byName(a: TeamPulsePerson, b: TeamPulsePerson) {
  return a.name.localeCompare(b.name);
}

export function buildTeamDayPulse(
  profiles: TeamPulseProfile[],
  leaves: TeamPulseLeave[],
  wfhRows: { user_id: string }[],
  today: Date,
): TeamDayPulseData {
  const people = new Map(
    profiles.map((profile) => [
      profile.id,
      {
        id: profile.id,
        name: profile.full_name || "Team member",
        avatar_url: profile.avatar_url || undefined,
      },
    ]),
  );

  const birthdays = profiles
    .filter((profile) => profile.date_of_birth && isBirthday(profile.date_of_birth, today))
    .map((profile) => people.get(profile.id)!)
    .sort(byName);

  // One row per member keeps the headcount accurate even if duplicate leave
  // requests or attendance rows exist for the same day.
  const leaveByUser = new Map<string, TeamPulseLeave>();
  leaves.forEach((leave) => {
    if (!leaveByUser.has(leave.user_id)) leaveByUser.set(leave.user_id, leave);
  });

  const onLeave = Array.from(leaveByUser.values())
    .map((leave): TeamPulseLeavePerson => ({
      ...(people.get(leave.user_id) || { id: leave.user_id, name: "Team member" }),
      leave_type: leave.leave_type || undefined,
      isHalf: !!leave.is_half_day,
      halfDayPeriod: leave.half_day_period === "second_half"
        ? "second_half"
        : leave.half_day_period === "first_half" ? "first_half" : undefined,
    }))
    .sort(byName);

  const wfh = Array.from(new Set(wfhRows.map((row) => row.user_id)))
    .map((id) => people.get(id) || { id, name: "Team member" })
    .sort(byName);

  return { birthdays, onLeave, wfh };
}
