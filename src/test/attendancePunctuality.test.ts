import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { punctualityPercentage } from "@/components/AttendanceReport";

describe("admin attendance punctuality", () => {
  it("uses on-time arrivals divided by attended days", () => {
    expect(punctualityPercentage(6, 1)).toBe(83);
    expect(punctualityPercentage(7, 4)).toBe(43);
  });

  it("shows full punctuality when no arrival is late", () => {
    expect(punctualityPercentage(8, 0)).toBe(100);
  });

  it("shows zero when every arrival is late", () => {
    expect(punctualityPercentage(6, 6)).toBe(0);
  });

  it("does not imply punctuality when no attendance exists", () => {
    expect(punctualityPercentage(0, 0)).toBeNull();
  });
});