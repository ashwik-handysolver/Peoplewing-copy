import { beforeEach, describe, expect, it } from "vitest";
import { coreRetryDelay, readTodaySnapshot, saveTodaySnapshot } from "@/lib/dashboardCore";

beforeEach(() => sessionStorage.clear());

describe("dashboard core fallback", () => {
  it("retries a failed core load at most three times, never sooner than 20 seconds", () => {
    expect(coreRetryDelay(0, () => 0)).toBe(20_000);
    expect(coreRetryDelay(1, () => 0)).toBe(45_000);
    expect(coreRetryDelay(2, () => 0)).toBe(90_000);
    expect(coreRetryDelay(3)).toBeNull();
  });

  it("spreads retries across members with up to 5 seconds of jitter", () => {
    expect(coreRetryDelay(0, () => 0.999)).toBe(24_995);
  });

  it("shows today's last known attendance only for the same member and day", () => {
    const rows = [{ id: "a1", clock_in: "2026-11-19T03:40:00Z", clock_out: null }];
    saveTodaySnapshot("u1", "2026-11-19", rows);
    expect(readTodaySnapshot("u1", "2026-11-19")).toEqual(rows);
    expect(readTodaySnapshot("u1", "2026-11-20")).toBeNull();
    expect(readTodaySnapshot("u2", "2026-11-19")).toBeNull();
  });
});
