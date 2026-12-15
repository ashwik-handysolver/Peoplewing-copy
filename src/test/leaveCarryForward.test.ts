import { describe, it, expect } from "vitest";
import { carryForwardDays, carryForwardReason } from "@/lib/leaveAllocation";

describe("carry forward", () => {
  it("carries the full unused balance with no cap", () => expect(carryForwardDays(7, null)).toBe(7));
  it("applies the cap", () => expect(carryForwardDays(7, 5)).toBe(5));
  it("never carries a negative balance", () => expect(carryForwardDays(-2, 5)).toBe(0));
  it("tags the source year", () => expect(carryForwardReason(2026)).toBe("Carry forward from 2026"));
});
