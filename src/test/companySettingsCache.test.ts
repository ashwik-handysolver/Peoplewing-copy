import { beforeEach, describe, expect, it, vi } from "vitest";
import { companySettingsCached, invalidateCompanySettings } from "@/lib/companySettingsCache";

beforeEach(() => { invalidateCompanySettings(); localStorage.clear(); vi.restoreAllMocks(); });

describe("company settings caching", () => {
  it("reuses saved settings across page reloads without another provider read", async () => {
    const loader = vi.fn().mockResolvedValue({ shift_start: "09:00" });
    await companySettingsCached("work-time", loader, 600_000);
    const { invalidate } = await import("@/lib/sessionCache");
    invalidate();
    expect(await companySettingsCached("work-time", loader, 600_000)).toEqual({ shift_start: "09:00" });
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it("expires settings and reloads them instead of silently serving stale rules", async () => {
    const loader = vi.fn().mockResolvedValue({ shift_start: "09:00" });
    await companySettingsCached("work-time", loader, 600_000);
    const { invalidate } = await import("@/lib/sessionCache");
    invalidate();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 600_001);
    await companySettingsCached("work-time", loader, 600_000);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it("invalidates saved settings immediately after an admin edit", async () => {
    const loader = vi.fn().mockResolvedValueOnce({ shift_start: "09:00" }).mockResolvedValueOnce({ shift_start: "10:00" });
    await companySettingsCached("work-time", loader, 600_000);
    invalidateCompanySettings("work-time");
    expect(await companySettingsCached("work-time", loader, 600_000)).toEqual({ shift_start: "10:00" });
  });
  it("does not persist failed requests or disguise them as empty settings", async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce([]);
    await expect(companySettingsCached("holidays", loader, 600_000)).rejects.toThrow("unavailable");
    expect(await companySettingsCached("holidays", loader, 600_000)).toEqual([]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});