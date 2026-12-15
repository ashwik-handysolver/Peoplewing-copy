import { useEffect, useState } from "react";

interface Props {
  show: boolean;
  name?: string;
  onDone?: () => void;
  durationMs?: number;
}

/**
 * A warm "end of day" overlay shown briefly after clocking out on web.
 * Dims the dashboard with a sunset-tinted veil, glides a sun below the
 * horizon, and surfaces a short sign-off line — then fades cleanly out.
 */
export default function SignOffOverlay({ show, name, onDone, durationMs = 2600 }: Props) {
  const [phase, setPhase] = useState<"idle" | "in" | "out">("idle");

  useEffect(() => {
    if (!show) return;
    setPhase("in");
    const outAt = setTimeout(() => setPhase("out"), durationMs - 600);
    const doneAt = setTimeout(() => {
      setPhase("idle");
      onDone?.();
    }, durationMs);
    return () => { clearTimeout(outAt); clearTimeout(doneAt); };
  }, [show, durationMs, onDone]);

  if (phase === "idle") return null;

  const visible = phase === "in";
  const first = (name || "").trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const sub = hour < 17 ? "Wrapping up early — enjoy the rest of your day." :
              hour < 21 ? "That's a wrap. Step away, breathe, recharge." :
                          "Late finish — rest well tonight.";

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
      aria-hidden="true"
      style={{
        opacity: visible ? 1 : 0,
        transition: "opacity 600ms ease-out",
      }}
    >
      {/* Dimming veil with warm sunset tint */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 80% at 50% 110%, hsl(20 70% 45% / 0.35) 0%, hsl(260 40% 8% / 0.55) 45%, hsl(240 50% 4% / 0.85) 100%)",
          backdropFilter: "blur(2px)",
          WebkitBackdropFilter: "blur(2px)",
        }}
      />

      {/* Horizon glow band */}
      <div
        className="absolute inset-x-0 bottom-0 h-1/2"
        style={{
          background:
            "linear-gradient(to top, hsl(28 85% 55% / 0.45), hsl(340 70% 45% / 0.18) 40%, transparent 75%)",
        }}
      />

      {/* Setting sun */}
      <div
        className="absolute left-1/2 h-40 w-40 -translate-x-1/2 rounded-full"
        style={{
          bottom: visible ? "-3rem" : "-9rem",
          background:
            "radial-gradient(circle at 50% 40%, hsl(45 100% 80%) 0%, hsl(28 95% 60%) 45%, hsl(12 85% 45% / 0.4) 80%, transparent 100%)",
          boxShadow:
            "0 0 80px hsl(28 95% 60% / 0.6), 0 0 160px hsl(20 80% 50% / 0.4)",
          transition: "bottom 2200ms cubic-bezier(0.4, 0, 0.2, 1), opacity 600ms",
          opacity: visible ? 0.95 : 0,
        }}
      />

      {/* Soft drifting particles */}
      {[...Array(12)].map((_, i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{
            left: `${(i * 83) % 100}%`,
            bottom: `${10 + ((i * 17) % 60)}%`,
            width: 3 + (i % 3),
            height: 3 + (i % 3),
            background: "hsl(40 100% 85% / 0.6)",
            boxShadow: "0 0 8px hsl(40 100% 70% / 0.7)",
            opacity: visible ? 0.7 : 0,
            transform: visible ? "translateY(-12px)" : "translateY(0)",
            transition: `transform ${1800 + i * 90}ms ease-out, opacity 800ms ease-out`,
            transitionDelay: `${i * 40}ms`,
          }}
        />
      ))}

      {/* Sign-off copy */}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
        style={{
          transform: visible ? "translateY(0)" : "translateY(8px)",
          transition: "transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <p className="text-xs uppercase tracking-[0.4em] text-white/60 mb-3">
          Signing off
        </p>
        <h2
          className="font-display text-4xl md:text-5xl font-semibold text-white"
          style={{ textShadow: "0 2px 20px hsl(20 80% 30% / 0.6)" }}
        >
          {first ? `See you tomorrow, ${first}.` : "See you tomorrow."}
        </h2>
        <p className="mt-3 max-w-md text-sm md:text-base text-white/75">
          {sub}
        </p>
      </div>
    </div>
  );
}
