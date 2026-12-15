import { describe, expect, it, vi } from "vitest";
import { authErrorCode, isRefreshConflict, recoverSessionOnce } from "@/lib/authRecovery";

describe("auth refresh conflict recovery", () => {
  it("recognizes refresh conflicts without matching unrelated auth errors", () => {
    expect(isRefreshConflict({ status: 409, message: "Conflict" })).toBe(true);
    expect(isRefreshConflict({ message: "Too many concurrent token refresh requests" })).toBe(true);
    expect(isRefreshConflict({ status: 401, message: "Invalid login credentials" })).toBe(false);
    expect(authErrorCode({ status: 409 })).toBe("409");
  });

  it("reads the winning tab session once", async () => {
    vi.useFakeTimers();
    const session = { user: { id: "member-1" } } as any;
    const readSession = vi.fn().mockResolvedValue({ data: { session }, error: null });
    const recovery = recoverSessionOnce(readSession);
    await vi.runAllTimersAsync();
    await expect(recovery).resolves.toBe(session);
    expect(readSession).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("returns null after one failed recovery read", async () => {
    vi.useFakeTimers();
    const readSession = vi.fn().mockResolvedValue({
      data: { session: null },
      error: { status: 409, message: "Concurrent refresh" },
    });
    const recovery = recoverSessionOnce(readSession);
    await vi.runAllTimersAsync();
    await expect(recovery).resolves.toBeNull();
    expect(readSession).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
import { isTransientAuthError, backoffDelay } from "@/lib/authRecovery";
describe("auth circuit breaker", () => {
  it("treats 5xx/network as transient but not bad credentials", () => {
    expect(isTransientAuthError({ status: 504 })).toBe(true);
    expect(isTransientAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch" })).toBe(true);
    expect(isTransientAuthError({ status: 400, message: "Invalid Refresh Token" })).toBe(false);
  });
  it("caps backoff at ~30s", () => {
    expect(backoffDelay(10)).toBeLessThanOrEqual(39_000);
  });
});
