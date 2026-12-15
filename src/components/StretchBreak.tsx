import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Sparkles, X, Play, Pause, SkipForward, Eye, Wind, ArrowUpDown, Hand, Smile, Leaf, Flower2 } from "lucide-react";

import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";


const LAST_KEY = "peoplewing-stretch-last";

type Exercise = {
  title: string;
  cue: string;
  seconds: number;
  Icon: typeof Eye;
  hue: string; // gradient class
};

const EXERCISES: Exercise[] = [
  { title: "Settle in",            cue: "Sit tall. Soften your shoulders. Let your breath slow.", seconds: 15, Icon: Leaf,       hue: "from-emerald-300/30 via-teal-200/20 to-sky-300/30" },
  { title: "Box breathing",        cue: "Inhale 4 · Hold 4 · Exhale 4 · Hold 4. Follow the orb.", seconds: 30, Icon: Wind,       hue: "from-sky-300/30 via-indigo-300/20 to-violet-300/30" },
  { title: "Eye reset · 20·20·20", cue: "Look 20 feet away. Soft gaze. Blink slowly.",            seconds: 20, Icon: Eye,        hue: "from-amber-200/30 via-rose-200/20 to-fuchsia-300/30" },
  { title: "Neck release",         cue: "Ear to shoulder, right then left. Move with breath.",    seconds: 20, Icon: ArrowUpDown,hue: "from-rose-200/30 via-pink-200/20 to-orange-200/30" },
  { title: "Wrist & hand flow",    cue: "Open · close · circle the wrists. Release the keyboard.",seconds: 15, Icon: Hand,       hue: "from-violet-300/30 via-purple-200/20 to-indigo-300/30" },
  { title: "Smile & arrive",       cue: "A small smile. You're back. Carry the calm with you.",   seconds: 20, Icon: Smile,      hue: "from-teal-200/30 via-emerald-200/20 to-lime-200/30" },
];

const TOTAL_SECONDS = EXERCISES.reduce((s, e) => s + e.seconds, 0);

export default function StretchBreak() {
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const tickRef = useRef<number | null>(null);





  // session timer
  useEffect(() => {
    if (!open || paused) return;
    tickRef.current = window.setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [open, paused]);

  // advance step
  useEffect(() => {
    if (!open) return;
    let acc = 0;
    for (let i = 0; i < EXERCISES.length; i++) {
      acc += EXERCISES[i].seconds;
      if (elapsed < acc) { setStepIdx(i); return; }
    }
    // finished
    finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, open]);

  function start() {
    setStepIdx(0); setElapsed(0); setPaused(false); setOpen(true);
    localStorage.setItem(LAST_KEY, String(Date.now()));
  }
  function finish(completed: boolean) {
    setOpen(false); setElapsed(0); setStepIdx(0); setPaused(false);
    if (completed) {
      toast({ title: "Welcome back 🌿", description: "Stretch break complete. Eyes refreshed." });
    }
  }
  function skip() {
    const targetEnd = EXERCISES.slice(0, stepIdx + 1).reduce((s, e) => s + e.seconds, 0);
    setElapsed(targetEnd);
  }

  const current = EXERCISES[stepIdx] ?? EXERCISES[0];
  const stepStart = useMemo(
    () => EXERCISES.slice(0, stepIdx).reduce((s, e) => s + e.seconds, 0),
    [stepIdx]
  );
  const stepElapsed = elapsed - stepStart;
  const stepProgress = Math.min(1, stepElapsed / current.seconds);
  const totalProgress = Math.min(1, elapsed / TOTAL_SECONDS);
  const remaining = Math.max(0, TOTAL_SECONDS - elapsed);
  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");

  return (
    <>
      {/* Trigger button — desktop only */}
      <button
        onClick={start}
        title="Take a 2-minute Stretch Break"
        aria-label="Take a Stretch Break"
        className="hidden md:flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors group"
      >
        <Flower2 className="h-[18px] w-[18px] sm:h-4 sm:w-4 text-muted-foreground group-hover:text-foreground group-hover:rotate-45 transition-transform duration-500" />
      </button>




      {/* Full-screen experience */}
      {open && createPortal(
        <div className="fixed inset-0 z-[100] overflow-hidden bg-[#0b1020] text-white">
          {/* Aurora layers */}
          <div className={cn(
            "absolute -inset-40 blur-3xl opacity-90 bg-gradient-to-br animate-aurora-1 transition-all duration-1000",
            current.hue
          )} />
          <div className="absolute -inset-40 blur-3xl opacity-60 bg-gradient-to-tr from-indigo-500/20 via-transparent to-emerald-400/20 animate-aurora-2" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent,rgba(11,16,32,0.75))]" />

          {/* Soft particles */}
          <div className="absolute inset-0 pointer-events-none">
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                className="absolute block h-1 w-1 rounded-full bg-white/40 animate-float-up"
                style={{
                  left: `${(i * 53) % 100}%`,
                  bottom: `-${(i * 7) % 40}px`,
                  animationDelay: `${(i % 9) * 0.7}s`,
                  animationDuration: `${10 + (i % 6) * 2}s`,
                }}
              />
            ))}
          </div>

          {/* Top bar */}
          <div className="relative z-10 flex items-center justify-between px-6 py-5">
            <div className="flex items-center gap-2 text-white/80">
              <Sparkles className="h-4 w-4 text-emerald-300" />
              <span className="text-xs uppercase tracking-[0.25em]">Stretch Break</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPaused((p) => !p)}
                className="h-9 w-9 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 backdrop-blur transition-colors"
                aria-label={paused ? "Resume" : "Pause"}
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                onClick={skip}
                className="h-9 w-9 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 backdrop-blur transition-colors"
                aria-label="Skip step"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                onClick={() => finish(false)}
                className="h-9 w-9 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 backdrop-blur transition-colors"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center stage */}
          <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center"
               style={{ height: "calc(100vh - 180px)" }}>
            <p className="text-[11px] uppercase tracking-[0.35em] text-white/60 mb-6">
              Step {stepIdx + 1} of {EXERCISES.length} · {current.title}
            </p>

            {/* Breathing orb */}
            <div className="relative h-64 w-64 md:h-80 md:w-80 mb-10">
              <div className="absolute inset-0 rounded-full bg-white/5 backdrop-blur-xl border border-white/10" />
              <div className="absolute inset-4 rounded-full bg-gradient-to-br from-white/15 to-white/0 animate-breathe" />
              <div className="absolute inset-10 rounded-full bg-gradient-to-tr from-emerald-300/40 via-sky-300/30 to-violet-300/40 blur-2xl animate-breathe" />
              <div className="absolute inset-0 flex items-center justify-center">
                <current.Icon className="h-12 w-12 text-white/90 animate-breathe-soft" />
              </div>
              {/* progress ring */}
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                <circle
                  cx="50" cy="50" r="48" fill="none"
                  stroke="rgba(255,255,255,0.85)" strokeWidth="0.8" strokeLinecap="round"
                  strokeDasharray={`${stepProgress * 301.6} 301.6`}
                  style={{ transition: "stroke-dasharray 1s linear" }}
                />
              </svg>
            </div>

            <h2 className="font-display text-3xl md:text-5xl font-light tracking-tight mb-4">
              {current.title}
            </h2>
            <p className="max-w-xl text-base md:text-lg text-white/75 leading-relaxed">
              {current.cue}
            </p>
          </div>

          {/* Bottom progress */}
          <div className="absolute bottom-0 left-0 right-0 z-10 px-8 pb-8">
            <div className="flex items-center justify-between mb-3 text-xs text-white/60 tabular-nums">
              <span>{mm}:{ss} remaining</span>
              <span>{Math.round(totalProgress * 100)}%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-300 via-sky-300 to-violet-300 transition-all duration-1000"
                style={{ width: `${totalProgress * 100}%` }}
              />
            </div>
            <div className="mt-4 flex justify-center gap-1.5">
              {EXERCISES.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 rounded-full transition-all",
                    i < stepIdx ? "w-6 bg-white/60" :
                    i === stepIdx ? "w-10 bg-white" : "w-6 bg-white/20"
                  )}
                />
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

    </>
  );
}
