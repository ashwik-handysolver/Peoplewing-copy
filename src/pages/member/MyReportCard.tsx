import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useNavigate } from "react-router-dom";
import { CalendarClock, ArrowLeft, FileText, Trophy, Target, Info, Eye, ClipboardList, Sparkles } from "lucide-react";
import { format } from "date-fns";
import { calcOverall, calcKraScore, periodLabels, scoreBand, gradientBg, useGradeBands, type KraLite } from "@/lib/reportCard";
import { cn } from "@/lib/utils";
import { FeatherIcon } from "@/components/Feather";
import { useFeathers, useFeathersEnabled } from "@/hooks/useFeathers";

type Cycle = { id: string; name: string; period_type: string; start_date: string; end_date: string; published_at: string | null; status?: string; };
type Kra = { id: string; cycle_id: string; title: string; description: string | null; weight: number; sort_order: number; };
type Kpi = { id: string; kra_id: string; title: string; description: string | null; weight: number; sort_order: number; };
type Rating = { kpi_id: string; score: number; feedback?: string | null; };

export default function MyReportCard() {
  const { user } = useAuth();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [upcoming, setUpcoming] = useState<Cycle[]>([]);
  const [selected, setSelected] = useState<Cycle | null>(null);
  const [previewCycle, setPreviewCycle] = useState<Cycle | null>(null);
  const [loading, setLoading] = useState(true);
  const [showScale, setShowScale] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      // Published cycles where user has ratings
      const { data: ratings } = await supabase.from("kpi_ratings").select("cycle_id").eq("user_id", user.id);
      const ids = Array.from(new Set((ratings || []).map((r: any) => r.cycle_id)));
      let published: Cycle[] = [];
      if (ids.length) {
        const { data: c } = await supabase.from("kpi_cycles").select("*").in("id", ids).order("end_date", { ascending: false });
        published = (c as any) || [];
      }
      setCycles(published);

      // Upcoming / in-progress cycles in the user's groups (not yet published for them)
      const publishedIds = new Set(published.map((c) => c.id));
      const { data: groups } = await supabase.from("feedback_group_members").select("group_id").eq("user_id", user.id);
      const groupIds = Array.from(new Set((groups || []).map((g: any) => g.group_id)));
      if (groupIds.length) {
        const { data: uc } = await supabase
          .from("kpi_cycles")
          .select("*")
          .in("group_id", groupIds)
          .order("end_date", { ascending: true });
        setUpcoming((((uc as any) || []) as Cycle[]).filter((c) => !publishedIds.has(c.id)));
      }
      setLoading(false);
    })();
  }, [user]);

  if (selected) return <ReportCardView cycle={selected} userId={user?.id || ""} onBack={() => setSelected(null)} />;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold flex items-center gap-2"><ClipboardList className="h-7 w-7 text-primary" />My Report Card</h1>
          <p className="text-muted-foreground text-sm mt-1">Your performance scorecards from each review cycle.</p>
        </div>
        <button
          onClick={() => setShowScale(true)}
          className="shrink-0 inline-flex items-center justify-center h-9 w-9 rounded-full bg-primary/10 hover:bg-primary/20 text-primary transition-colors"
          title="View grading scale"
        >
          <Info className="h-5 w-5" />
        </button>
      </div>

      <FeathersTotalCard userId={user?.id} />


      {upcoming.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <CalendarClock className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-display font-semibold">Upcoming Reviews</h2>
            <span className="text-xs text-muted-foreground">· Preview what you'll be scored on</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {upcoming.map(c => (
              <Card key={c.id} className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-primary/50" />
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">{periodLabels[c.period_type]}</p>
                      <h3 className="text-lg font-display font-semibold truncate">{c.name}</h3>
                      <p className="text-xs text-muted-foreground mt-1">{format(new Date(c.start_date), "MMM d")} – {format(new Date(c.end_date), "MMM d, yyyy")}</p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 capitalize">{c.status || "draft"}</Badge>
                  </div>
                  <Button size="sm" variant="outline" className="mt-4 w-full" onClick={() => setPreviewCycle(c)}>
                    <Eye className="h-4 w-4 mr-1" />View KRA / KPI
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="h-40 grid place-items-center"><div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>
      ) : cycles.length === 0 && upcoming.length === 0 ? (
        <Card><CardContent className="py-16 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/10 grid place-items-center mb-3"><FileText className="h-7 w-7 text-primary" /></div>
          <p className="text-muted-foreground">No published report cards yet. Once your reviewer publishes results, they will appear here.</p>
        </CardContent></Card>
      ) : cycles.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-lg font-display font-semibold">Published Reports</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {cycles.map(c => (
              <ReportCardPreview key={c.id} cycle={c} userId={user?.id || ""} onOpen={() => setSelected(c)} />
            ))}
          </div>
        </div>
      ) : null}

      <GradeScaleDialog open={showScale} onClose={() => setShowScale(false)} />
      <KraPreviewDialog cycle={previewCycle} onClose={() => setPreviewCycle(null)} />
    </div>
  );
}

function KraPreviewDialog({ cycle, onClose }: { cycle: Cycle | null; onClose: () => void }) {
  const [kras, setKras] = useState<Kra[]>([]);
  const [kpis, setKpis] = useState<Kpi[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!cycle) return;
    setLoading(true);
    (async () => {
      const { data: kraData } = await supabase.from("kras").select("*").eq("cycle_id", cycle.id).order("sort_order");
      const list = (kraData as any) || [];
      setKras(list);
      const ids = list.map((k: Kra) => k.id);
      if (ids.length) {
        const { data: kpiData } = await supabase.from("kpis").select("*").in("kra_id", ids).order("sort_order");
        setKpis((kpiData as any) || []);
      } else {
        setKpis([]);
      }
      setLoading(false);
    })();
  }, [cycle?.id]);

  return (
    <Dialog open={!!cycle} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Target className="h-5 w-5 text-primary" />{cycle?.name}</DialogTitle>
          <DialogDescription>
            These are the KRAs and KPIs (with weightage) you'll be scored on. Your actual scores will appear here once your reviewer publishes the results.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="h-32 grid place-items-center"><div className="h-7 w-7 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>
        ) : kras.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No KRAs have been set up for this cycle yet.</p>
        ) : (
          <div className="space-y-3 mt-2">
            {kras.map(kra => {
              const childs = kpis.filter(k => k.kra_id === kra.id);
              return (
                <div key={kra.id} className="rounded-xl border border-border/40 overflow-hidden">
                  <div className="bg-muted/30 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-semibold truncate">{kra.title}</h4>
                      {kra.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{kra.description}</p>}
                    </div>
                    <Badge variant="outline" className="shrink-0">Weight {kra.weight}%</Badge>
                  </div>
                  <div className="divide-y divide-border/40">
                    {childs.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-3">No KPIs defined.</p>
                    ) : childs.map(k => (
                      <div key={k.id} className="p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{k.title}</p>
                          {k.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{k.description}</p>}
                        </div>
                        <Badge variant="secondary" className="shrink-0">{k.weight}%</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function GradeScaleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const bands = useGradeBands();
  const { enabled: feathersEnabled } = useFeathersEnabled();
  const sorted = bands.slice().sort((a, b) => a.sort_order - b.sort_order);
  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Info className="h-5 w-5 text-primary" />Grading Scale</DialogTitle>
          <DialogDescription>How your overall score is graded.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          {sorted.map(b => (
            <div key={b.grade} className="flex items-center gap-3 rounded-xl border p-3">
              <div className="h-10 w-10 rounded-lg grid place-items-center text-sm font-bold text-white shrink-0" style={{ backgroundImage: `linear-gradient(to right, ${b.tone_from}, ${b.tone_to})` }}>
                {b.grade}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{b.label}</p>
                <p className="text-xs text-muted-foreground">Score {b.min_score}+ / 10</p>
              </div>
              {feathersEnabled && (b.points ?? 0) > 0 && (
                <div className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-white shrink-0" style={{ backgroundImage: `linear-gradient(to right, ${b.tone_from}, ${b.tone_to})` }}>
                  <FeatherIcon size={12} animate={false} />
                  {b.points}
                </div>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}


function ReportCardPreview({ cycle, userId, onOpen }: { cycle: Cycle; userId: string; onOpen: () => void }) {
  const [score, setScore] = useState<number | null>(null);
  const bands = useGradeBands();
  useEffect(() => {
    (async () => {
      const { data: kraData } = await supabase.from("kras").select("id, weight").eq("cycle_id", cycle.id);
      const kraIds = (kraData || []).map((k: any) => k.id);
      if (!kraIds.length) { setScore(null); return; }
      const { data: kpiData } = await supabase.from("kpis").select("id, kra_id, weight").in("kra_id", kraIds);
      const { data: rd } = await supabase.from("kpi_ratings").select("kpi_id, score").eq("cycle_id", cycle.id).eq("user_id", userId);
      const scores: Record<string, number> = {};
      (rd || []).forEach((r: any) => { scores[r.kpi_id] = Number(r.score); });
      const kraLite: KraLite[] = (kraData as any[]).map(k => ({ id: k.id, weight: Number(k.weight) || 0, kpis: (kpiData || []).filter((p: any) => p.kra_id === k.id).map((p: any) => ({ id: p.id, weight: Number(p.weight) || 0 })) }));
      setScore(calcOverall(kraLite, scores));
    })();
  }, [cycle.id, userId]);

  const band = score !== null ? scoreBand(score, bands) : null;
  return (
    <button onClick={onOpen} className="text-left">
      <Card className={cn("relative overflow-hidden hover:-translate-y-0.5 transition-all", band && "border-primary/30")}>
        {band && <div className="absolute inset-x-0 top-0 h-1" style={gradientBg(band)} />}
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">{periodLabels[cycle.period_type]}</p>
              <h3 className="text-lg font-display font-semibold truncate">{cycle.name}</h3>
              <p className="text-xs text-muted-foreground mt-1">{format(new Date(cycle.start_date), "MMM d")} – {format(new Date(cycle.end_date), "MMM d, yyyy")}</p>
            </div>
            {score !== null && band && (
              <div className="rounded-2xl p-3 text-center shadow-lg" style={gradientBg(band, "to bottom right")}>
                <div className="text-2xl font-bold text-white tabular-nums leading-none">{(Math.trunc(score * 100) / 100).toFixed(2)}</div>
                <div className="text-[10px] text-white/80 mt-0.5">/ 10</div>
              </div>
            )}
          </div>
          {band && <Badge className="mt-3 text-white border-0" style={gradientBg(band)}>{band.grade} · {band.label}</Badge>}
        </CardContent>
      </Card>
    </button>
  );
}

function ReportCardView({ cycle, userId, onBack }: { cycle: Cycle; userId: string; onBack: () => void }) {
  const navigate = useNavigate();
  const [kras, setKras] = useState<Kra[]>([]);
  const [kpis, setKpis] = useState<Kpi[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [feedback, setFeedback] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const bands = useGradeBands();
  const { enabled: feathersEnabled } = useFeathersEnabled();
  const { entries: featherEntries } = useFeathers(userId);
  const cycleFeather = featherEntries.find(e => e.cycle_id === cycle.id);

  useEffect(() => {
    (async () => {
      const { data: kraData } = await supabase.from("kras").select("*").eq("cycle_id", cycle.id).order("sort_order");
      const list = (kraData as any) || []; setKras(list);
      const kraIds = list.map((k: Kra) => k.id);
      if (kraIds.length) {
        const { data: kpiData } = await supabase.from("kpis").select("*").in("kra_id", kraIds).order("sort_order");
        setKpis((kpiData as any) || []);
      }
      const { data: rd } = await supabase.from("kpi_ratings").select("kpi_id, score, feedback").eq("cycle_id", cycle.id).eq("user_id", userId);
      setRatings((rd as any) || []);
      const { data: fb } = await supabase.from("kpi_overall_feedback" as any).select("feedback").eq("cycle_id", cycle.id).eq("user_id", userId).maybeSingle();
      setFeedback((fb as any)?.feedback || "");
      setLoading(false);
    })();
  }, [cycle.id, userId]);

  if (loading) return <div className="h-40 grid place-items-center"><div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>;

  const scoreMap: Record<string, number> = {};
  const kpiFbMap: Record<string, string> = {};
  ratings.forEach(r => { scoreMap[r.kpi_id] = Number(r.score); if (r.feedback) kpiFbMap[r.kpi_id] = r.feedback; });
  const kraLite: KraLite[] = kras.map(k => ({ id: k.id, weight: Number(k.weight) || 0, kpis: kpis.filter(p => p.kra_id === k.id).map(p => ({ id: p.id, weight: Number(p.weight) || 0 })) }));
  const overall = calcOverall(kraLite, scoreMap);
  const band = overall !== null ? scoreBand(overall, bands) : null;
  const pct = overall !== null ? (overall / 10) * 100 : 0;
  const circ = 2 * Math.PI * 56;
  const dash = (pct / 100) * circ;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" />Back to Report Cards</Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            navigate(
              `/assistant?q=${encodeURIComponent(
                `Coach me on my "${cycle.name}" report card: explain my score and grade, my strongest and weakest areas based on the weightage and my reviewer's feedback, and give me a practical plan to improve next cycle.`,
              )}`,
            )
          }
        >
          <Sparkles className="h-4 w-4 mr-1" />Ask Wingman how to improve
        </Button>
      </div>

      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border/40 p-6 sm:p-10 shadow-2xl" style={band ? gradientBg(band, "to bottom right") : undefined}>
        <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.4),transparent_60%)]" />
        <div className="absolute -top-12 -right-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative grid sm:grid-cols-[180px_1fr] gap-6 items-center text-white">
          <div className="relative h-[140px] w-[140px] mx-auto sm:mx-0">
            <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
              <circle cx="64" cy="64" r="56" stroke="rgba(255,255,255,0.2)" strokeWidth="10" fill="none" />
              <circle cx="64" cy="64" r="56" stroke="white" strokeWidth="10" fill="none"
                strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} className="transition-all duration-1000" />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="text-4xl font-bold tabular-nums leading-none">{overall !== null && overall !== undefined ? (Math.trunc(overall * 100) / 100).toFixed(2) : "—"}</div>
                <div className="text-xs opacity-80 mt-1">/ 10</div>
              </div>
            </div>
          </div>
          <div className="text-center sm:text-left">
            <p className="text-xs uppercase tracking-[0.2em] opacity-80">{periodLabels[cycle.period_type]} Review</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold mt-1">{cycle.name}</h2>
            <p className="text-sm opacity-90 mt-1">{format(new Date(cycle.start_date), "MMM d")} – {format(new Date(cycle.end_date), "MMM d, yyyy")}</p>
            {band && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/20 backdrop-blur px-4 py-1.5 text-sm font-semibold">
                  <Trophy className="h-4 w-4" />Grade {band.grade} · {band.label}
                </div>
                {feathersEnabled && cycleFeather && cycleFeather.points > 0 && (
                  <div className="feather-burst inline-flex items-center gap-1.5 rounded-full bg-white/25 backdrop-blur px-3 py-1.5 text-sm font-semibold">
                    <FeatherIcon size={16} />+{cycleFeather.points} Feathers
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {feedback && feedback.trim() && (
        <Card className="overflow-hidden border-primary/20">
          <div className="h-1 bg-gradient-to-r from-primary to-primary/40" />
          <CardContent className="p-5">
            <h3 className="text-lg font-display font-semibold flex items-center gap-2 mb-2">
              <Trophy className="h-5 w-5 text-primary" />Overall Feedback
            </h3>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{feedback}</p>
          </CardContent>
        </Card>
      )}

      {/* KRA breakdown */}
      <div className="space-y-4">
        <h3 className="text-lg font-display font-semibold flex items-center gap-2"><Target className="h-5 w-5 text-primary" />Breakdown</h3>
        {kras.map(kra => {
          const childs = kpis.filter(k => k.kra_id === kra.id);
          const ks: Record<string, number | undefined> = {};
          childs.forEach(c => { if (scoreMap[c.id] !== undefined) ks[c.id] = scoreMap[c.id]; });
          const kraScore = calcKraScore({ id: kra.id, weight: 0, kpis: childs.map(c => ({ id: c.id, weight: Number(c.weight) || 0 })) }, ks);
          const kBand = kraScore !== null ? scoreBand(kraScore, bands) : null;
          return (
            <Card key={kra.id} className="overflow-hidden">
              {kBand && <div className="h-1" style={gradientBg(kBand)} />}
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-semibold">{kra.title}</h4>
                    <p className="text-xs text-muted-foreground">Weight {kra.weight}%</p>
                  </div>
                  {kraScore !== null && kBand && (
                    <div className="text-right">
                      <div className="text-2xl font-bold tabular-nums" style={{ color: kBand.text }}>{(Math.trunc(kraScore * 100) / 100).toFixed(2)}<span className="text-sm text-muted-foreground">/10</span></div>
                    </div>
                  )}
                </div>
                <div className="space-y-3">
                  {childs.map(k => {
                    const s = scoreMap[k.id];
                    const has = typeof s === "number";
                    const sBand = has ? scoreBand(s, bands) : null;
                    return (
                      <div key={k.id}>
                        <div className="flex items-center justify-between text-sm mb-1.5">
                          <span className="truncate pr-2">{k.title} <span className="text-xs text-muted-foreground">· {k.weight}%</span></span>
                          <span className="font-semibold tabular-nums" style={sBand ? { color: sBand.text } : undefined}>{has ? (Math.trunc(s * 100) / 100).toFixed(2) : "—"}<span className="text-xs text-muted-foreground">/10</span></span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          {has && <div className="h-full transition-all duration-700" style={{ width: `${(s / 10) * 100}%`, ...gradientBg(sBand!) }} />}
                        </div>
                        {kpiFbMap[k.id] && (
                          <p className="mt-1.5 text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed border-l-2 border-primary/30 pl-2">{kpiFbMap[k.id]}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function FeathersTotalCard({ userId }: { userId?: string }) {
  const { enabled, loaded } = useFeathersEnabled();
  const { total, entries, loading } = useFeathers(userId);
  if (!loaded || !enabled) return null;
  const recent = entries.slice(0, 3);
  return (
    <Card className="overflow-hidden border-primary/30 relative">
      <div className="absolute inset-0 pointer-events-none opacity-70 bg-[radial-gradient(circle_at_15%_30%,hsl(45_95%_60%/0.18),transparent_55%),radial-gradient(circle_at_85%_70%,hsl(280_85%_65%/0.18),transparent_55%)]" />
      <CardContent className="relative p-5 sm:p-6 flex flex-wrap items-center gap-5">
        <div className="h-16 w-16 rounded-2xl bg-background/70 grid place-items-center shadow-inner shrink-0">
          <FeatherIcon size={40} />
        </div>
        <div className="flex-1 min-w-[180px]">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Your Feathers</p>
          <p className="text-3xl sm:text-4xl font-display font-bold tabular-nums leading-tight bg-clip-text text-transparent bg-gradient-to-r from-amber-400 via-pink-400 to-violet-400">
            {loading ? "…" : total.toLocaleString()}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Keep climbing the grades to earn more 🪶
          </p>
        </div>
        {recent.length > 0 && (
          <div className="flex flex-wrap gap-2 max-w-full">
            {recent.map(e => (
              <span key={e.id} className="inline-flex items-center gap-1.5 rounded-full bg-background/60 border border-border/60 px-3 py-1 text-xs">
                <FeatherIcon size={12} animate={false} />
                <span className="font-semibold tabular-nums">+{e.points}</span>
                {e.grade && <span className="text-muted-foreground">· {e.grade}</span>}
              </span>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
