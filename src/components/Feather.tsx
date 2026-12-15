import { cn } from "@/lib/utils";

/**
 * Beautiful animated feather icon with gradient stroke + subtle drifting shimmer.
 * Uses CSS-only animation so it stays buttery on mobile too.
 */
export function FeatherIcon({
  className,
  size = 22,
  animate = true,
}: { className?: string; size?: number; animate?: boolean }) {
  const id = "feather-grad-" + size;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cn("inline-block drop-shadow-[0_0_8px_hsl(var(--primary)/0.45)]", animate && "feather-float", className)}
      fill="none"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="45%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={id + "-shine"} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0" />
          <stop offset="50%" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Main feather shape */}
      <path
        d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5l6.74-6.76z"
        stroke={`url(#${id})`}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={`url(#${id})`}
        fillOpacity="0.18"
      />
      <path d="M16 8 2 22" stroke={`url(#${id})`} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M17.5 15H9" stroke={`url(#${id})`} strokeWidth="1.6" strokeLinecap="round" />
      {/* Shimmer overlay */}
      {animate && (
        <path
          d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5l6.74-6.76z"
          stroke={`url(#${id}-shine)`}
          strokeWidth="0.7"
          fill="none"
          className="feather-shine"
        />
      )}
    </svg>
  );
}

export function FeatherCountBadge({
  count,
  loading,
  onClick,
}: { count: number; loading?: boolean; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={`${count} Feathers earned`}
      title={`${count} Feathers earned`}
      className={cn(
        "group relative hidden md:inline-flex items-center gap-1.5 h-9 pl-2 pr-3 rounded-full",
        "bg-gradient-to-r from-amber-400/10 via-pink-400/10 to-violet-500/10",
        "border border-border/60 hover:border-primary/40 transition-all duration-300",
        "hover:shadow-[0_0_24px_-4px_hsl(var(--primary)/0.55)] hover:-translate-y-0.5"
      )}
    >
      <FeatherIcon size={18} />
      <span className="text-sm font-semibold tabular-nums bg-clip-text text-transparent bg-gradient-to-r from-amber-400 via-pink-400 to-violet-400">
        {loading ? "…" : count.toLocaleString()}
      </span>
      <span className="pointer-events-none absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity bg-[radial-gradient(circle_at_30%_50%,hsl(var(--primary)/0.18),transparent_60%)]" />
    </button>
  );
}
