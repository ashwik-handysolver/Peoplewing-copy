import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ai-elements/shimmer";
import wingmanMark from "@/assets/wingman-ai.png";
import type { WavRecording } from "@/lib/wavRecorder";

type Props = {
  state: "idle" | "recording" | "transcribing";
  recording: WavRecording | null;
  disabled: boolean;
  onStart: () => Promise<void>;
  onStop: () => Promise<void>;
  onCancel: () => void;
};

export function WingmanVoiceControl({ state, recording, disabled, onStart, onStop, onCancel }: Props) {
  const [starting, setStarting] = useState(false);
  const startPending = useRef(false);
  const [seconds, setSeconds] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const active = state !== "idle" || starting;

  useEffect(() => {
    if (state !== "recording") return;
    setSeconds(0);
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  // Auto-finish when the speaker pauses after talking (single-turn hands-free).
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;
  useEffect(() => {
    if (state !== "recording" || !recording) return;
    const analyser = recording.context.createAnalyser();
    analyser.fftSize = 512;
    recording.source.connect(analyser);
    const samples = new Uint8Array(512);
    const startedAt = performance.now();
    let noiseFloor = 0.01;
    let spokeMs = 0;
    let silentSince: number | null = null;
    let last = startedAt;
    let done = false;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      analyser.getByteTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((s, v) => s + ((v - 128) / 128) ** 2, 0) / samples.length);
      if (now - startedAt < 400) { noiseFloor = Math.max(noiseFloor, level); return; }
      const threshold = Math.max(0.02, noiseFloor * 2.5);
      if (level > threshold) { spokeMs += dt; silentSince = null; return; }
      if (spokeMs < 300) {
        if (now - startedAt > 10000 && !done) { done = true; void onStopRef.current(); }
        return;
      }
      silentSince ??= now;
      if (now - silentSince > 1800 && !done) { done = true; void onStopRef.current(); }
    }, 100);
    return () => {
      window.clearInterval(timer);
      try { recording.source.disconnect(analyser); } catch { /* already stopped */ }
      analyser.disconnect();
    };
  }, [state, recording]);

  // Lock page scroll and allow Escape to cancel while the immersive overlay is open.
  useEffect(() => {
    if (!active) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && state === "recording") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [active, state, onCancel]);

  // One animation loop: draws the big wave and publishes mic energy to the overlay via a CSS variable,
  // so the orb glow, scale and ripple rings all breathe with the real voice.
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const stage = canvas.closest(".wvo-stage") as HTMLElement | null;
    const analyser = recording?.context.createAnalyser();
    if (analyser && recording) {
      analyser.fftSize = 512;
      recording.source.connect(analyser);
    }
    const samples = new Uint8Array(512);
    const theme = getComputedStyle(canvas);
    const colors = ["--secondary", "--primary", "--voice-highlight"].map((token) => `hsl(${theme.getPropertyValue(token).trim()})`);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let energy = 0;
    const draw = (now: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      let level = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(samples);
        level = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
      }
      energy += (Math.min(level * 5, 1) - energy) * 0.15;
      stage?.style.setProperty("--wvo-energy", energy.toFixed(3));
      const phase = reduced ? 0 : now / 650;
      const amplitude = reduced ? 8 : state === "recording" ? 7 + energy * 30 : 12;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      colors.forEach((color, i) => gradient.addColorStop(i / 2, color));
      ctx.lineCap = "round";
      for (let layer = 0; layer < 4; layer++) {
        ctx.beginPath();
        ctx.strokeStyle = gradient;
        ctx.globalAlpha = 1 - layer * 0.2;
        ctx.lineWidth = layer === 0 ? 3.5 : 2;
        for (let x = 0; x <= width; x += 2) {
          const position = x / width;
          const envelope = Math.sin(position * Math.PI) ** 1.5;
          const y = height / 2 + Math.sin(position * Math.PI * 5 - phase + layer * 0.7) * envelope * amplitude * (1 - layer * 0.12);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!reduced) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      stage?.style.removeProperty("--wvo-energy");
      if (analyser && recording) {
        try { recording.source.disconnect(analyser); } catch { /* Recorder may already be stopped. */ }
        analyser.disconnect();
      }
    };
  }, [active, recording, state]);

  const start = async () => {
    if (startPending.current || disabled || state !== "idle") return;
    startPending.current = true;
    setStarting(true);
    try { await onStart(); } finally { startPending.current = false; setStarting(false); }
  };

  return (
    <>
      <Button
        type="button" size="icon" variant="ghost" className="wingman-mic h-10 w-10 shrink-0 rounded-full"
        data-recording={state === "recording"}
        onClick={state === "recording" ? () => void onStop() : () => void start()}
        disabled={starting || state === "transcribing" || (disabled && state !== "recording")}
        aria-label={starting ? "Connecting microphone" : state === "recording" ? "Stop recording" : state === "transcribing" ? "Transcribing audio" : "Start voice input"}
        title={state === "recording" ? "Stop recording" : "Voice input"}
      >
        {starting || state === "transcribing" ? <Loader2 className="motion-safe:animate-spin" /> : state === "recording" ? <Square className="size-3.5 fill-current" /> : <Mic />}
      </Button>
      {active &&
        createPortal(
          <div className="wvo" role="dialog" aria-modal="true" aria-label="Wingman voice input">
            <span className="wvo-glow" aria-hidden="true" />
            <div className="wvo-stage">
              <div className="wvo-orb-wrap" aria-hidden="true">
                <span className="wvo-ring r1" />
                <span className="wvo-ring r2" />
                <span className="wvo-ring r3" />
                <span className="wvo-orb-glow" />
                <span className="wvo-orb">
                  <img src={wingmanMark} alt="" className="h-2/3 w-2/3 object-contain" />
                </span>
              </div>
              <p className="wvo-status" role="status">
                {state === "transcribing" ? <Shimmer as="span">Transcribing…</Shimmer> : starting ? "Connecting microphone…" : "Listening…"}
              </p>
              <p className="wvo-timer" aria-hidden="true">
                {state === "recording" ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Wingman"}
              </p>
              <canvas ref={canvasRef} className="wvo-wave" aria-hidden="true" />
              <div className="wvo-actions">
                {state === "recording" ? (
                  <>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={onCancel} aria-label="Cancel recording" title="Cancel recording"><X /></Button>
                    <Button type="button" variant="ghost" className="wingman-voice-finish h-10 rounded-full px-6" onClick={() => void onStop()}>
                      <Square className="size-3 fill-current" /> Done
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">{state === "transcribing" ? "Turning your voice into text…" : "Give the browser a moment"}</span>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
