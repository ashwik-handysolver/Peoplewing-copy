import { describe, expect, it } from "vitest";
import { reusableAllowance } from "@/lib/wfhAllowance";

describe("WFH allowance reuse", () => {
  const remembered = { userId: "member-1", year: 2026, data: { days_allowed: 12 } };

  it("reuses the row already read by the core load for the same member and year", () => {
    expect(reusableAllowance(remembered, "member-1", 2026)).toEqual({ data: { days_allowed: 12 } });
  });

  it("reuses a remembered 'no allowance row' result instead of re-reading it", () => {
    expect(reusableAllowance({ userId: "member-1", year: 2026, data: null }, "member-1", 2026))
      .toEqual({ data: null });
  });

  it("never serves another member's allowance row", () => {
    expect(reusableAllowance(remembered, "member-2", 2026)).toBeUndefined();
  });

  it("never serves last year's allowance row", () => {
    expect(reusableAllowance(remembered, "member-1", 2025)).toBeUndefined();
  });

  it("asks for a fresh read when nothing was remembered", () => {
    expect(reusableAllowance(null, "member-1", 2026)).toBeUndefined();
  });
});
