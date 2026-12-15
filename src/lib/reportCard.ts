import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface KpiLite { id: string; weight: number; }
export interface KraLite { id: string; weight: number; kpis: KpiLite[]; }

/** Returns weighted KRA score on /10 from a map of kpiId -> score (0..10). */
export function calcKraScore(kra: KraLite, scores: Record<string, number | undefined>): number | null {
  const rated = kra.kpis.filter(k => typeof scores[k.id] === "number");
  if (!rated.length) return null;
  const totalW = rated.reduce((s, k) => s + (Number(k.weight) || 0), 0);
  if (totalW <= 0) return rated.reduce((s, k) => s + (scores[k.id] as number), 0) / rated.length;
  return rated.reduce((s, k) => s + (scores[k.id] as number) * (Number(k.weight) || 0), 0) / totalW;
}

/** Returns overall weighted score on /10 across KRAs. */
export function calcOverall(kras: KraLite[], scores: Record<string, number | undefined>): number | null {
  const withScores = kras
    .map(k => ({ k, s: calcKraScore(k, scores) }))
    .filter(x => x.s !== null) as { k: KraLite; s: number }[];
  if (!withScores.length) return null;
  const totalW = withScores.reduce((s, x) => s + (Number(x.k.weight) || 0), 0);
  if (totalW <= 0) return withScores.reduce((s, x) => s + x.s, 0) / withScores.length;
  return withScores.reduce((s, x) => s + x.s * (Number(x.k.weight) || 0), 0) / totalW;
}

export interface GradeBand {
  id?: string;
  grade: string;
  label: string;
  min_score: number;
  tone_from: string;
  tone_to: string;
  text_color: string;
  sort_order: number;
  points?: number;
}

export interface ResolvedBand {
  grade: string;
  label: string;
  from: string;
  to: string;
  text: string;
  points?: number;
}

export const DEFAULT_BANDS: GradeBand[] = [
  { grade: "A+", label: "Outstanding",          min_score: 9.0, tone_from: "#34d399", tone_to: "#14b8a6", text_color: "#34d399", sort_order: 1, points: 100 },
  { grade: "A",  label: "Exceeds Expectations", min_score: 7.5, tone_from: "#38bdf8", tone_to: "#6366f1", text_color: "#38bdf8", sort_order: 2, points: 75 },
  { grade: "B",  label: "Meets Expectations",   min_score: 6.0, tone_from: "#a78bfa", tone_to: "#e879f9", text_color: "#a78bfa", sort_order: 3, points: 50 },
  { grade: "C",  label: "Needs Improvement",    min_score: 4.0, tone_from: "#fbbf24", tone_to: "#f97316", text_color: "#fbbf24", sort_order: 4, points: 20 },
  { grade: "D",  label: "Underperforming",      min_score: 0.0, tone_from: "#f43f5e", tone_to: "#dc2626", text_color: "#fb7185", sort_order: 5, points: 0 },
];

/** Resolve a score (0..10) against a list of bands (defaults if not provided). Picks highest band whose min_score <= score. */
export function scoreBand(score: number, bands?: GradeBand[] | null): ResolvedBand {
  const list = (bands && bands.length ? bands : DEFAULT_BANDS)
    .slice()
    .sort((a, b) => b.min_score - a.min_score);
  const match = list.find(b => score >= b.min_score) || list[list.length - 1];
  return { grade: match.grade, label: match.label, from: match.tone_from, to: match.tone_to, text: match.text_color, points: match.points };
}

export const gradientBg = (b: ResolvedBand, dir: "to right" | "to bottom right" = "to right") => ({
  backgroundImage: `linear-gradient(${dir}, ${b.from}, ${b.to})`,
});

let _cache: GradeBand[] | null = null;
let _inflight: Promise<GradeBand[]> | null = null;
export async function loadGradeBands(): Promise<GradeBand[]> {
  if (_cache) return _cache;
  if (_inflight) return _inflight;
  _inflight = (async () => {
    const { data } = await supabase.from("kpi_grade_bands" as any).select("*").order("sort_order");
    const list = (data && data.length ? (data as any as GradeBand[]) : DEFAULT_BANDS);
    _cache = list;
    return list;
  })();
  return _inflight;
}
export function invalidateGradeBands() { _cache = null; _inflight = null; }

export function useGradeBands(): GradeBand[] {
  const [bands, setBands] = useState<GradeBand[]>(_cache || DEFAULT_BANDS);
  useEffect(() => { loadGradeBands().then(setBands); }, []);
  return bands;
}

export const periodLabels: Record<string, string> = {
  monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-Yearly", yearly: "Yearly",
};
