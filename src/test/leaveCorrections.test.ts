import { describe, expect, it } from "vitest";
import { canEditApprovedLeaveType, canWithdrawApprovedLeave } from "../lib/leaveCorrections";

const TODAY = new Date(2026, 10, 20);

describe("HR leave corrections", () => {
  it("lets HR withdraw an approved leave whose date has passed", () => {
    expect(canWithdrawApprovedLeave("approved", "2026-11-01", { allowPast: true, today: TODAY })).toBe(true);
  });

  it("keeps past approved leave withdrawals unavailable to members", () => {
    expect(canWithdrawApprovedLeave("approved", "2026-11-01", { today: TODAY })).toBe(false);
  });

  it("allows members to withdraw current or future approved leave", () => {
    expect(canWithdrawApprovedLeave("approved", "2026-11-20", { today: TODAY })).toBe(true);
    expect(canWithdrawApprovedLeave("approved", "2026-11-21", { today: TODAY })).toBe(true);
  });

  it("allows leave-type correction only for approved requests", () => {
    expect(canEditApprovedLeaveType("approved")).toBe(true);
    expect(canEditApprovedLeaveType("pending")).toBe(false);
    expect(canEditApprovedLeaveType("rejected")).toBe(false);
    expect(canEditApprovedLeaveType("withdrawn")).toBe(false);
  });
});
