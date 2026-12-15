import { useEffect, useState } from "react";
import { Plane, Check, X } from "lucide-react";

type Props = {
  open: boolean;
  summary?: string;
  onClose: () => void;
};

/**
 * A contained, in-page “plane taking off” confirmation that plays directly on
 * the leave screen instead of covering the whole viewport.
 */
export default function LeaveFlightBanner({ open, summary, onClose }: Props) {
  const [phase, setPhase] = useState<"in" | "out">("in");

  useEffect(() => {
    if (!open) return;
    setPhase("in");
    const t1 = window.setTimeout(() => setPhase("out"), 5200);
    const t2 = window.setTimeout(onClose, 5800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl h-44 md:h-52 bg-[#0b1020] border border-white/10 shadow-2xl mb-6 transition-opacity duration-500 ${
        phase === "out" ? "opacity-0" : "opacity-100"
      }`}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-3 right-3 z-30 p-1.5 rounded-full bg-white/10 text-white/70 hover:bg-white/20 hover:text-white transition-colors"
        aria-label="Close"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      {/* themed sky background */}
      <div className="absolute inset-0 bg-[#0b1020]" />
      <div className="absolute -inset-40 blur-3xl opacity-70 bg-gradient-to-br from-primary/20 via-sky-300/10 to-emerald-300/15 animate-aurora-1" />
      <div className="absolute -inset-40 blur-3xl opacity-50 bg-gradient-to-tr from-indigo-500/15 via-transparent to-primary/15 animate-aurora-2" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent,rgba(11,16,32,0.85))]" />

      {/* drifting clouds */}
      <div className="absolute inset-0 pointer-events-none">
        {CLOUDS.map((c, i) => (
          <span
            key={i}
            className="absolute block rounded-full bg-white/[0.07] blur-md animate-cloud-drift-inline"
            style={{
              width: c.w,
              height: c.h,
              left: c.left,
              top: c.top,
              animationDelay: `${i * 1.2}s`,
              animationDuration: `${18 + (i % 4) * 4}s`,
            }}
          />
        ))}
      </div>

      {/* flight path */}
      <div className="relative z-10 w-full h-full pointer-events-none">
        {/* contrail dots */}
        <div className="absolute inset-0">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className="absolute h-1.5 w-1.5 rounded-full bg-white/40 animate-contrail"
              style={{
                left: `${10 + i * 7}%`,
                top: `${42 - i * 2}%`,
                animationDelay: `${0.4 + i * 0.12}s`,
              }}
            />
          ))}
        </div>

        {/* plane */}
        <div className="absolute animate-plane-flight-inline">
          <div className="relative">
            <div className="absolute -inset-6 rounded-full bg-primary/25 blur-2xl animate-plane-glow" />
            <div className="relative flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-white/20 to-white/5 border border-white/20 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl">
              <Plane className="h-6 w-6 md:h-7 md:w-7 text-white/95 rotate-[-45deg]" strokeWidth={1.8} />
            </div>
            <span className="absolute right-full top-1/2 -translate-y-1/2 mr-1 h-0.5 w-12 bg-gradient-to-r from-transparent to-white/30 rounded-full" />
          </div>
        </div>
      </div>

      {/* confirmation text */}
      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end px-6 pb-4 text-center bg-gradient-to-t from-[#0b1020]/90 via-[#0b1020]/40 to-transparent pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 mb-2 animate-calm-rise">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[#0b1020]">
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
          <span className="text-[10px] uppercase tracking-[0.3em] text-white/80">Request sent</span>
        </div>
        <h2 className="font-display text-lg md:text-2xl font-light tracking-tight text-white animate-calm-rise">
          Your time off is taking flight
        </h2>
        {summary && (
          <p className="mt-1 text-xs md:text-sm text-white/70 animate-calm-rise">{summary}</p>
        )}
      </div>
    </div>
  );
}

const CLOUDS = [
  { w: "12rem", h: "3rem", left: "-5%", top: "8%" },
  { w: "8rem", h: "2rem", left: "70%", top: "5%" },
  { w: "14rem", h: "3.5rem", left: "55%", top: "70%" },
  { w: "6rem", h: "1.5rem", left: "20%", top: "78%" },
  { w: "10rem", h: "2.5rem", left: "85%", top: "55%" },
];
