import { describe, it, expect } from "vitest";
import { clipLeaveToYear, countLeaveDays, offDayIndexSet } from "@/lib/leaveAllocation";

const off = offDayIndexSet(["saturday", "sunday"]);
const leave = { start_date: "2026-12-30", end_date: "2027-01-04" };
const days = (y: number) => { const c = clipLeaveToYear(leave, y); return countLeaveDays(c.start_date, c.end_date, false, off); };

describe("cross-year leave", () => {
  it("deducts 2 working days from 2026", () => expect(days(2026)).toBe(2));
  it("deducts 2 working days from 2027", () => expect(days(2027)).toBe(2));
});
