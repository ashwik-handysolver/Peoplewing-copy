import { describe, expect, it } from "vitest";
import { buildTeamDayPulse } from "@/lib/teamDayPulse";

const today = new Date(2026, 10, 19, 10, 0, 0);
const profiles = [
  { id: "a", full_name: "Asha Rao", avatar_url: "asha.jpg", date_of_birth: "1994-11-19" },
  { id: "b", full_name: "Bala Dev", avatar_url: null, date_of_birth: "1992-04-03" },
  { id: "c", full_name: "Chitra Sen", avatar_url: null, date_of_birth: null },
];

describe("buildTeamDayPulse", () => {
  it("includes only people whose birthday is today", () => {
    const pulse = buildTeamDayPulse(profiles, [], [], today);
    expect(pulse.birthdays.map((person) => person.name)).toEqual(["Asha Rao"]);
  });

  it("counts each member on leave once and preserves half-day details", () => {
    const pulse = buildTeamDayPulse(profiles, [
      { user_id: "b", leave_type: "earned", is_half_day: true, half_day_period: "second_half" },
      { user_id: "b", leave_type: "earned", is_half_day: true, half_day_period: "second_half" },
    ], [], today);
    expect(pulse.onLeave).toHaveLength(1);
    expect(pulse.onLeave[0]).toMatchObject({ name: "Bala Dev", isHalf: true, halfDayPeriod: "second_half" });
  });

  it("deduplicates WFH attendance rows and ignores leave and WFH for other people", () => {
    const pulse = buildTeamDayPulse(profiles, [], [
      { user_id: "c" },
      { user_id: "c" },
    ], today);
    expect(pulse.onLeave).toEqual([]);
    expect(pulse.wfh.map((person) => person.name)).toEqual(["Chitra Sen"]);
  });
});
