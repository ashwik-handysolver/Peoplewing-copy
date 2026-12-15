export type EnergyMood = "on_fire" | "calm" | "low" | "sick";

export interface EnergyMeta {
  id: EnergyMood;
  label: string;
  emoji: string;
  tagline: string;
  /** Solid hex/HSL color used for glows, rings, accents */
  ring: string;
  /** Tailwind classes for chip background + text */
  chip: string;
  /** Tailwind border accent for cards */
  border: string;
  /** Soft tint background for cards */
  tint: string;
  /** Animation class on the emoji */
  emojiAnim: string;
  /** Aura ring animation class */
  auraAnim: string;
}

export const ENERGY_META: Record<EnergyMood, EnergyMeta> = {
  on_fire: {
    id: "on_fire",
    label: "On Fire",
    emoji: "🔥",
    tagline: "Unstoppable energy today",
    ring: "#f97316",
    chip: "bg-orange-500/15 text-orange-400 border border-orange-500/30",
    border: "border-orange-500/50",
    tint: "bg-gradient-to-br from-orange-500/10 via-transparent to-transparent",
    emojiAnim: "animate-energy-flame",
    auraAnim: "animate-energy-pulse-fire",
  },
  calm: {
    id: "calm",
    label: "Calm",
    emoji: "🌿",
    tagline: "Steady and focused",
    ring: "#10b981",
    chip: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
    border: "border-emerald-500/50",
    tint: "bg-gradient-to-br from-emerald-500/10 via-transparent to-transparent",
    emojiAnim: "animate-energy-sway",
    auraAnim: "animate-energy-pulse-calm",
  },
  low: {
    id: "low",
    label: "Low",
    emoji: "🌧️",
    tagline: "Running on reserves",
    ring: "#3b82f6",
    chip: "bg-blue-500/15 text-blue-400 border border-blue-500/30",
    border: "border-blue-500/50",
    tint: "bg-gradient-to-br from-blue-500/10 via-transparent to-transparent",
    emojiAnim: "animate-energy-drift",
    auraAnim: "animate-energy-pulse-low",
  },
  sick: {
    id: "sick",
    label: "Sick",
    emoji: "🤒",
    tagline: "Take it easy today",
    ring: "#a78bfa",
    chip: "bg-violet-500/15 text-violet-400 border border-violet-500/30",
    border: "border-violet-500/50",
    tint: "bg-gradient-to-br from-violet-500/10 via-transparent to-transparent",
    emojiAnim: "animate-energy-wobble",
    auraAnim: "animate-energy-pulse-sick",
  },
};

export const ENERGY_ORDER: EnergyMood[] = ["on_fire", "calm", "low", "sick"];

export function todayDateString(): string {
  // Local-date string YYYY-MM-DD, matches DB default (Asia/Kolkata is close enough for client display)
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
