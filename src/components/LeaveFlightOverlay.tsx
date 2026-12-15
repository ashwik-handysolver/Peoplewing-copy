import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plane, Check } from "lucide-react";

type Props = {
  open: boolean;
  summary?: string;
  onClose: () => void;
};

/**
 * A whimsical “plane taking off” confirmation shown after a leave request
 * is submitted. Flies across a themed sky and auto-dismisses.
 * Web-only: hidden on mobile viewports.
 */
export default function LeaveFlightOverlay({ open, summary, onClose }: Props) {
  const [phase, setPhase] = useState<"in" | "out">("in");

  useEffect(() => {
    if (!open) return;
    setPhase("in");
    const t1 = window.setTimeout(() => setPhase("out"), 5200);
    const t2 = window.setTimeout(onClose, 5800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[110] hidden md:flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        phase === "out" ? "opacity-0" : "opacity-100"
      }`}
    >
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
            className="absolute block rounded-full bg-white/[0.07] blur-md animate-cloud-drift"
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

      {/* flight path container */}
      <div className="relative z-10 w-full max-w-4xl h-72 md:h-96 pointer-events-none">
        {/* contrail dots */}
        <div className="absolute inset-0">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className="absolute h-1.5 w-1.5 rounded-full bg-white/40 animate-contrail"
              style={{
                left: `${10 + i * 7}%`,
                top: `${55 - i * 2.5}%`,
                animationDelay: `${0.4 + i * 0.12}s`,
              }}
            />
          ))}
        </div>

        {/* plane */}
        <div className="absolute left-0 top-1/2 animate-plane-flight">
          <div className="relative">
            <div className="absolute -inset-6 rounded-full bg-primary/25 blur-2xl animate-plane-glow" />
            <div className="relative flex h-16 w-16 md:h-20 md:w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-white/20 to-white/5 border border-white/20 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.35)] backdrop-blur-xl">
              <Plane className="h-8 w-8 md:h-10 md:w-10 text-white/95 rotate-[-45deg]" strokeWidth={1.8} />
            </div>
            {/* little wings trail */}
            <span className="absolute right-full top-1/2 -translate-y-1/2 mr-1 h-0.5 w-16 bg-gradient-to-r from-transparent to-white/30 rounded-full" />
          </div>
        </div>
      </div>

      {/* confirmation text */}
      <div className="relative z-10 -mt-8 px-8 text-center animate-calm-rise">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 mb-4">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[#0b1020]">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          <span className="text-[11px] uppercase tracking-[0.3em] text-white/80">Request sent</span>
        </div>
        <h2 className="font-display text-3xl md:text-5xl font-light tracking-tight text-white">
          Your time off is taking flight
        </h2>
        {summary && <p className="mt-3 text-sm md:text-base text-white/70">{summary}</p>}
        <p className="mt-2 max-w-md text-sm md:text-base text-white/55 leading-relaxed">
          Sit back, relax, and let your manager review the request. We will notify you once it lands.
        </p>
        <p className="mt-8 text-[11px] uppercase tracking-[0.2em] text-white/35">Click anywhere to continue</p>
      </div>
    </div>,
    document.body
  );
}

const CLOUDS = [
  { w: "14rem", h: "3.5rem", left: "-5%", top: "12%" },
  { w: "10rem", h: "2.5rem", left: "70%", top: "8%" },
  { w: "16rem", h: "4rem", left: "55%", top: "75%" },
  { w: "8rem", h: "2rem", left: "20%", top: "82%" },
  { w: "12rem", h: "3rem", left: "85%", top: "55%" },
];
