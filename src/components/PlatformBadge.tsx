import { PLATFORM_META, type DevicePlatform } from "@/lib/devicePlatform";

export default function PlatformBadge({ platform }: { platform?: string | null }) {
  if (platform !== "mobile" && platform !== "web") return null;
  const m = PLATFORM_META[platform as DevicePlatform];
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border border-border bg-muted/40 text-muted-foreground align-middle">
      <span aria-hidden>{m.emoji}</span>{m.label}
    </span>
  );
}
