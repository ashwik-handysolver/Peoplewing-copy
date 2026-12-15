export type DevicePlatform = "mobile" | "web";

/** Local-only check (no network): installed app or phone/tablet browser → mobile. */
export function getDevicePlatform(): DevicePlatform {
  if (typeof window === "undefined") return "web";
  try {
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as any).standalone === true;
    if (standalone) return "mobile";
    const ua = navigator.userAgent || "";
    if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)) return "mobile";
    // iPadOS reports as Mac with touch
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return "mobile";
  } catch {
    /* ignore */
  }
  return "web";
}

export const PLATFORM_META: Record<DevicePlatform, { label: string; emoji: string }> = {
  mobile: { label: "Mobile", emoji: "📱" },
  web: { label: "Web", emoji: "💻" },
};
