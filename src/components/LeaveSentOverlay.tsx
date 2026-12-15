import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Leaf, Check } from "lucide-react";

type Props = {
  open: boolean;
  summary?: string;
  onClose: () => void;
};

/**
 * A calm, breathing confirmation shown after a leave request is submitted.
 * Auto-dismisses after a short breath cycle.
 */
export default function LeaveSentOverlay({ open, summary, onClose }: Props) {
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
      className={`fixed inset-0 z-[110] flex flex-col items-center justify-center overflow-hidden bg-[#0b1020] text-white transition-opacity duration-500 ${
        phase === "out" ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* aurora depth */}
      <div className="absolute -inset-40 blur-3xl opacity-80 bg-gradient-to-br from-emerald-300/25 via-teal-200/15 to-sky-300/25 animate-aurora-1" />
      <div className="absolute -inset-40 blur-3xl opacity-60 bg-gradient-to-tr from-indigo-500/20 via-transparent to-emerald-400/20 animate-aurora-2" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent,rgba(11,16,32,0.8))]" />

      {/* drifting motes */}
      <div className="absolute inset-0 pointer-events-none">
        {Array.from({ length: 14 }).map((_, i) => (
          <span
            key={i}
            className="absolute block h-1 w-1 rounded-full bg-white/40 animate-float-up"
            style={{
              left: `${(i * 67) % 100}%`,
              bottom: `-${(i * 9) % 40}px`,
              animationDelay: `${(i % 7) * 0.6}s`,
              animationDuration: `${11 + (i % 5) * 2}s`,
            }}
          />
        ))}
      </div>

      {/* breathing 3D orb */}
      <div className="relative z-10 h-56 w-56 md:h-72 md:w-72">
        <span className="absolute inset-0 rounded-full border border-white/20 animate-ripple-out" />
        <span className="absolute inset-0 rounded-full border border-white/10 animate-ripple-out" style={{ animationDelay: "1.6s" }} />
        <div className="absolute inset-0 rounded-full bg-white/5 backdrop-blur-xl border border-white/15 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6),inset_0_2px_0_0_rgba(255,255,255,0.25)]" />
        <div className="absolute inset-6 rounded-full bg-gradient-to-br from-white/25 via-white/5 to-transparent animate-breathe" />
        <div className="absolute inset-12 rounded-full bg-gradient-to-tr from-emerald-300/50 via-sky-300/30 to-violet-300/40 blur-2xl animate-breathe" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative">
            <Leaf className="h-14 w-14 text-white/90 animate-breathe-soft" />
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-[#0b1020] shadow-[0_3px_0_0_rgba(0,0,0,0.35)]">
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-10 px-8 text-center animate-calm-rise">
        <p className="text-[11px] uppercase tracking-[0.35em] text-white/60">Request sent</p>
        <h2 className="mt-3 font-display text-3xl md:text-4xl font-light tracking-tight">
          Now take a breath
        </h2>
        {summary && <p className="mt-3 text-sm text-white/70">{summary}</p>}
        <p className="mt-2 max-w-md text-sm md:text-base text-white/60 leading-relaxed">
          Your manager will review it shortly. Inhale slowly, let your shoulders drop, and enjoy the wait.
        </p>
        <p className="mt-8 text-[11px] uppercase tracking-[0.2em] text-white/35">Tap anywhere to continue</p>
      </div>
    </div>,
    document.body
  );
}
