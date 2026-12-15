import { afterEach, describe, expect, it, vi } from "vitest";
import { dashboardRequest } from "@/lib/dashboardRequest";

afterEach(() => vi.useRealTimers());
describe("dashboard read recovery", () => {
  it("preserves successful records", async () => {
    const result = { data: [{ id: "saved-record" }], error: null };
    expect(await dashboardRequest(Promise.resolve(result))).toEqual(result);
  });
  it("rebuilds a transient failed read and recovers without extra successful reads", async () => {
    vi.useFakeTimers();
    const result = { data: [{ id: "saved-record" }], error: null, status: 200 };
    const read = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { message: "Unavailable" }, status: 503 })
      .mockResolvedValue(result);
    const outcome = dashboardRequest(read);
    await vi.runAllTimersAsync();
    expect(await outcome).toEqual(result);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("caps transient read retries at two", async () => {
    vi.useFakeTimers();
    const read = vi.fn().mockResolvedValue({ data: null, error: { message: "Unavailable" }, status: 500 });
    const outcome = expect(dashboardRequest(read)).rejects.toThrow("unavailable");
    await vi.runAllTimersAsync();
    await outcome;
    expect(read).toHaveBeenCalledTimes(3);
  });
  it("never retries permission or authentication errors", async () => {
    for (const status of [400, 401, 403, 429]) {
      const read = vi.fn().mockResolvedValue({ data: null, error: { message: "Denied" }, status });
      await expect(dashboardRequest(read)).rejects.toThrow("unavailable");
      expect(read).toHaveBeenCalledTimes(1);
    }
  });
  it("rejects provider errors instead of showing false empty records", async () => {
    await expect(dashboardRequest(Promise.resolve({ data: null, error: { status: 504 } }))).rejects.toThrow("unavailable");
  });
  it("bounds stalled reads and aborts the request", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const pending = Object.assign(new Promise<never>(() => {}), {
      abortSignal: (value: AbortSignal) => { signal = value; return new Promise<never>(() => {}); },
    });
    const outcome = expect(dashboardRequest(pending)).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(15_000);
    await outcome;
    expect(signal?.aborted).toBe(true);
  });
});