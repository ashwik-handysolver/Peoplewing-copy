import { ENERGY_META, EnergyMood } from "@/lib/energy";
import { cn } from "@/lib/utils";

interface Props {
  mood: EnergyMood | null;
  children: React.ReactNode;
  /** Show animated emoji badge over corner */
  showBadge?: boolean;
  className?: string;
}

/** Wraps an avatar with a mood aura ring + animated emoji badge. */
export default function EnergyAvatarRing({ mood, children, showBadge = true, className }: Props) {
  if (!mood) return <>{children}</>;
  const meta = ENERGY_META[mood];

  return (
    <div className={cn("relative", className)}>
      {/* Aura glow */}
      <div
        className={cn("pointer-events-none absolute -inset-1 rounded-full", meta.auraAnim)}
        style={{
          background: `radial-gradient(circle, ${meta.ring}66 0%, transparent 70%)`,
        }}
        aria-hidden
      />
      {/* Ring */}
      <div
        className="pointer-events-none absolute -inset-0.5 rounded-full"
        style={{ boxShadow: `0 0 0 2px ${meta.ring}, 0 0 14px ${meta.ring}88` }}
        aria-hidden
      />
      <div className="relative">{children}</div>
      {showBadge && (
        <span
          className={cn(
            "absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-background border border-border/60 flex items-center justify-center text-[11px] leading-none shadow-md",
            meta.emojiAnim
          )}
          title={meta.label}
          aria-label={meta.label}
        >
          {meta.emoji}
        </span>
      )}
    </div>
  );
}
