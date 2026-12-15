import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, differenceInCalendarDays, startOfDay } from "date-fns";
import { Target, CheckCircle2, Circle, ArrowRight, Flame, Sparkles, TrendingUp, Info, ChevronDown, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import confetti from "canvas-confetti";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  TooltipProvider, Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { computeGCR, getGoalOutcome, outcomeStyles } from "@/lib/goalStatus";
import { cached } from "@/lib/sessionCache";
import { getMyAssignedGoals, invalidateMyAssignedGoals } from "@/lib/focusTasks";
import { getMyDashboardWidgets } from "@/lib/dashboardData";

interface Goal {
  id: string;
  title: string;
  due_date: string;
  priority: string;
  status: string;
  project_id: string | null;
  completed_at: string | null;
}

interface Project { id: string; name: string; color: string; }

const priorityStyles: Record<string, string> = {
  high: "bg-destructive/15 text-destructive border-destructive/30",
  medium: "bg-warning/15 text-warning border-warning/30",
  low: "bg-primary/15 text-primary border-primary/30",
};

function fireCelebration() {
  const duration = 2500;
  const end = Date.now() + duration;
  const colors = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#60a5fa"];

  // Big initial burst
  confetti({
    particleCount: 120,
    spread: 90,
    origin: { y: 0.6 },
    colors,
    scalar: 1.1,
  });

  // Side cannons
  (function frame() {
    confetti({ particleCount: 4, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors });
    confetti({ particleCount: 4, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();

  // Star shower
  setTimeout(() => {
    confetti({
      particleCount: 60, spread: 160, startVelocity: 35, origin: { y: 0.4 },
      shapes: ["star" as any], colors: ["#fde047", "#fbbf24", "#f59e0b"],
    });
  }, 250);
}

export default function GoalsWidget() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [projects, setProjects] = useState<Record<string, Project>>({});
  const [loading, setLoading] = useState(true);
  const [completingGoal, setCompletingGoal] = useState<Goal | null>(null);
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const load = async (initial = false) => {
    if (!user) return;
    // First load: the dashboard's combined widgets read supplies goals and
    // their projects (primed into the caches below), so this sends nothing.
    // If that read failed, show nothing rather than re-asking per table.
    if (initial) {
      try { await getMyDashboardWidgets(user.id); }
      catch { setGoals([]); setLoading(false); return; }
    }
    // Shared with the Focus card, so the dashboard reads goals once.
    const list = (await getMyAssignedGoals(user.id).catch(() => [])) as Goal[];
    setGoals(list);

    const projIds = Array.from(new Set(list.map((g) => g.project_id).filter(Boolean) as string[]));
    if (projIds.length) {
      const ps = await cached(
        `dashboard-goal-projects:${projIds.sort().join(",")}`,
        async () => {
          const { data } = await supabase.from("projects").select("id, name, color").in("id", projIds);
          return data || [];
        },
        5 * 60 * 1000,
      );
      const map: Record<string, Project> = {};
      (ps || []).forEach((p: any) => { map[p.id] = p; });
      setProjects(map);
    }
    setLoading(false);
  };

  useEffect(() => { load(true); }, [user]);

  const onToggleClick = async (g: Goal) => {
    if (g.status === "not_completed") return;
    if (g.status === "completed" || g.status === "pending_approval") {
      // Reopen
      await supabase
        .from("goals")
        .update({ status: "in_progress", completed_at: null, consumed_hours: null } as any)
        .eq("id", g.id);
      if (user) invalidateMyAssignedGoals(user.id);
      load();
      return;
    }
    setHours("");
    setCompletingGoal(g);
  };

  const confirmComplete = async () => {
    if (!completingGoal) return;
    const parsed = parseFloat(hours);
    if (isNaN(parsed) || parsed < 0) {
      toast.error("Please enter valid hours");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("goals")
      .update({
        status: "pending_approval",
        completed_at: new Date().toISOString(),
        consumed_hours: parsed,
      } as any)
      .eq("id", completingGoal.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setCompletingGoal(null);
    setShowBurst(true);
    if (user) invalidateMyAssignedGoals(user.id);
    fireCelebration();
    toast.success("Submitted for approval! 🎉");
    setTimeout(() => setShowBurst(false), 2800);
    load();
  };

  if (loading) return null;
  if (goals.length === 0) return null;

  const completed = goals.filter((g) => g.status === "completed").length;
  const total = goals.length;
  const pct = Math.round((completed / total) * 100);
  const active = goals.filter((g) => g.status !== "completed" && g.status !== "not_completed").slice(0, 3);
  const gcr = computeGCR(goals);
  const gcrColor =
    gcr.rate >= 80 ? "hsl(var(--success))" :
    gcr.rate >= 50 ? "hsl(var(--warning))" :
    "hsl(var(--destructive))";
  const gcrLabel =
    gcr.judged === 0 ? "Build your streak" :
    gcr.rate >= 90 ? "Unstoppable 🔥" :
    gcr.rate >= 75 ? "Crushing it 💪" :
    gcr.rate >= 50 ? "Solid pace 🚀" :
    gcr.rate >= 25 ? "Room to grow" :
    "Bounce back time";

  return (
    <>
      <div className="relative rounded-2xl overflow-hidden border border-border bg-card shadow-xl">
        <div className="absolute inset-0 opacity-30 pointer-events-none"
          style={{ background: "radial-gradient(circle at top right, hsl(var(--primary) / 0.25), transparent 60%)" }}
        />
        {showBurst && (
          <div className="absolute inset-0 pointer-events-none z-20 flex items-center justify-center">
            <div className="animate-scale-in">
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-success/20 backdrop-blur-md border border-success/40 text-success font-semibold text-sm shadow-lg">
                <Sparkles className="h-4 w-4 animate-pulse" /> Goal completed!
              </div>
            </div>
          </div>
        )}
        <div className="relative p-5 md:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <Target className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="font-display font-bold text-foreground">My Goals</h2>
                <p className="text-xs text-muted-foreground">{completed} of {total} completed</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate("/my-goals")}
                className="text-xs font-medium text-primary hover:text-primary/80 flex items-center gap-1"
              >
                View all <ArrowRight className="h-3 w-3" />
              </button>
              <button
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Collapse goals" : "Expand goals"}
                aria-expanded={expanded}
                className="h-7 w-7 rounded-lg border border-border bg-muted/40 hover:bg-muted flex items-center justify-center transition-colors"
              >
                <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", expanded && "rotate-180")} />
              </button>
            </div>
          </div>

          <div className="mb-4 rounded-2xl p-4 border border-border bg-gradient-to-br from-muted/40 to-muted/10 relative overflow-hidden">
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{ background: `radial-gradient(circle at top right, ${gcrColor}, transparent 65%)` }}
            />
            <div className="relative flex items-center gap-4">
              {/* 3D realistic GCR dial */}
              {(() => {
                const uid = `gcr-dashboard-${user?.id || "me"}`;
                const dash = (gcr.rate / 100) * 188.5;
                return (
                  <div
                    className="relative h-20 w-20 shrink-0 rounded-full"
                    style={{
                      background: "linear-gradient(145deg, hsl(var(--muted)), hsl(var(--card)))",
                      boxShadow: `inset 0 2px 5px hsl(var(--foreground) / 0.12), inset 0 -2px 5px hsl(var(--background) / 0.6), 0 7px 16px -7px ${gcrColor.replace(")", " / 0.55)")}`,
                    }}
                  >
                    <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full -rotate-90">
                      <defs>
                        <linearGradient id={`${uid}-arc`} x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor={gcrColor} stopOpacity="1" />
                          <stop offset="55%" stopColor={gcrColor} stopOpacity="0.82" />
                          <stop offset="100%" stopColor={gcrColor} stopOpacity="1" />
                        </linearGradient>
                        <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
                          <feDropShadow dx="0" dy="1.4" stdDeviation="1.6" floodColor={gcrColor} floodOpacity="0.55" />
                        </filter>
                      </defs>
                      {/* track groove */}
                      <circle cx="40" cy="40" r="30" stroke="hsl(var(--foreground) / 0.10)" strokeWidth="9" fill="none" />
                      <circle cx="40" cy="40" r="30" stroke="hsl(var(--background) / 0.55)" strokeWidth="3.5" fill="none" />
                      {/* dark base of the arc for depth */}
                      <circle cx="40" cy="40" r="30" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="8.5" fill="none"
                        strokeLinecap="round" strokeDasharray={`${dash} 188.5`} transform="translate(0,1.4)" />
                      {/* main arc */}
                      <circle cx="40" cy="40" r="30" stroke={`url(#${uid}-arc)`} strokeWidth="8" fill="none"
                        strokeLinecap="round" strokeDasharray={`${dash} 188.5`} filter={`url(#${uid}-glow)`} />
                      {/* top highlight on the arc */}
                      <circle cx="40" cy="40" r="31.6" stroke="hsl(0 0% 100% / 0.35)" strokeWidth="1.6" fill="none"
                        strokeLinecap="round" strokeDasharray={`${Math.max(0, dash - 5)} 188.5`} />
                    </svg>
                    {/* glossy inner cap */}
                    <div
                      className="absolute inset-[11px] rounded-full flex flex-col items-center justify-center"
                      style={{
                        background: "linear-gradient(160deg, hsl(var(--card)), hsl(var(--muted) / 0.7))",
                        boxShadow: "inset 0 1px 1px hsl(0 0% 100% / 0.18), 0 3px 8px -4px hsl(var(--foreground) / 0.35)",
                      }}
                    >
                      <span className="text-base font-display font-bold text-foreground leading-none drop-shadow-sm">{gcr.rate}</span>
                      <span className="text-[10px] text-muted-foreground font-semibold tracking-wide">GCR</span>
                    </div>
                  </div>
                );
              })()}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" />
                  <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Goal Completion Rate</p>
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-xs">
                        <p className="font-semibold mb-1">How GCR is calculated</p>
                        <p className="mb-1">Only <b>judged</b> goals (completed, overdue, or marked not completed) count toward your rate. Active goals are not included.</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-xs">
                          <li><b>On Time</b> — completed on or before due date: +100 pts</li>
                          <li><b>Late</b> — completed after due date: +50 pts</li>
                          <li><b>Overdue</b> — past due and not completed: −50 pts</li>
                        </ul>
                        <p className="mt-1">Your GCR is the average score, capped between 0% and 100%.</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <p className="text-sm font-medium mt-0.5" style={{ color: gcrColor }}>{gcrLabel}</p>
                <div className="flex gap-3 mt-2 text-[10px] text-muted-foreground flex-wrap">
                  <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-success" /><b className="text-foreground">{gcr.onTime}</b> on time</span>
                  <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warning" /><b className="text-foreground">{gcr.late}</b> late</span>
                  <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-destructive" /><b className="text-foreground">{gcr.overdue}</b> overdue</span>
                </div>
              </div>
            </div>
          </div>

          {expanded && (<>
          <div className="mb-5">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-muted-foreground font-medium">Overall progress</span>
              <span className="text-foreground font-bold">{pct}%</span>
            </div>
            <div
              className="relative h-3.5 rounded-full inset-3d overflow-hidden"
              style={{
                boxShadow:
                  "inset 0 2px 5px -1px hsl(var(--surface-shadow-strong)), inset 0 -1px 0 0 hsl(var(--surface-inner-highlight)), 0 1px 0 0 hsl(var(--surface-inner-highlight))",
              }}
            >
              <div
                className="relative h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${pct}%`,
                  background:
                    "linear-gradient(180deg, hsl(280 85% 72%), hsl(var(--primary)) 55%, hsl(258 70% 46%))",
                  boxShadow:
                    "0 1px 2px 0 hsl(258 70% 30% / 0.5), 0 0 10px -2px hsl(var(--primary) / 0.55), inset 0 1px 0 0 hsl(0 0% 100% / 0.45), inset 0 -2px 3px -1px hsl(258 70% 25% / 0.45)",
                }}
              >
                {/* glossy top highlight */}
                <div
                  className="absolute inset-x-0 top-0 h-1/2 rounded-full pointer-events-none"
                  style={{
                    background: "linear-gradient(180deg, hsl(0 0% 100% / 0.4), transparent)",
                  }}
                />
              </div>
            </div>

            {pct === 100 && (
              <p className="text-xs text-success font-semibold mt-2 flex items-center gap-1">
                <Flame className="h-3 w-3" /> All goals smashed! 🎉
              </p>
            )}
          </div>

          {active.length > 0 ? (
            <div className="space-y-2">
              {active.map((g) => {
                // Parse YYYY-MM-DD as a local date to avoid UTC shifts
                const [y, m, d] = g.due_date.split("T")[0].split("-").map(Number);
                const due = new Date(y, (m || 1) - 1, d || 1);
                const daysLeft = differenceInCalendarDays(due, startOfDay(new Date()));
                const overdue = daysLeft < 0;
                const proj = g.project_id ? projects[g.project_id] : null;
                const pending = g.status === "pending_approval";
                return (
                  <button
                    key={g.id}
                    onClick={() => onToggleClick(g)}
                    className="w-full group flex items-center gap-3 p-3 rounded-xl bg-muted/40 hover:bg-muted/70 transition-all text-left"
                  >
                    {pending
                      ? <Clock className="h-5 w-5 text-warning shrink-0" />
                      : <Circle className="h-5 w-5 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{g.title}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {pending && (
                          <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded border", outcomeStyles.pending_approval.className)}>
                            {outcomeStyles.pending_approval.label}
                          </span>
                        )}
                        <span className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded border",
                          priorityStyles[g.priority] || priorityStyles.medium
                        )}>
                          {g.priority.toUpperCase()}
                        </span>
                        {proj && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border flex items-center gap-1"
                            style={{ borderColor: `${proj.color}50`, color: proj.color, background: `${proj.color}15` }}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: proj.color }} />
                            {proj.name}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* 3D calendar-style day counter */}
                    {(() => {
                      const tone = overdue
                        ? "var(--destructive)"
                        : daysLeft <= 3
                        ? "var(--warning)"
                        : "var(--primary)";
                      const top = overdue ? "OVER BY" : daysLeft === 0 ? "DUE" : "IN";
                      const bottom = overdue
                        ? Math.abs(daysLeft) === 1 ? "DAY" : "DAYS"
                        : daysLeft === 0
                        ? "TODAY"
                        : daysLeft === 1
                        ? "DAY"
                        : "DAYS";
                      const value = overdue ? String(Math.abs(daysLeft)) : String(daysLeft);
                      return (
                        <div
                          className="shrink-0 w-[62px] transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-[-2deg]"
                          style={{ perspective: "300px" }}
                          title={format(due, "MMM dd, yyyy")}
                        >
                          {/* outer case */}
                          <div
                            className="relative rounded-[14px] p-[3px]"
                            style={{
                              background: `linear-gradient(160deg, hsl(${tone} / 0.85), hsl(${tone} / 0.45) 45%, hsl(${tone} / 0.7))`,
                              boxShadow: `0 10px 18px -8px hsl(${tone} / 0.6), 0 2px 4px hsl(0 0% 0% / 0.35), inset 0 1px 0 hsl(0 0% 100% / 0.35), inset 0 -2px 3px hsl(0 0% 0% / 0.3)`,
                            }}
                          >
                            {/* rings */}
                            <div className="absolute -top-[3px] left-0 right-0 z-20 flex justify-center gap-3">
                              {[0, 1].map((i) => (
                                <span
                                  key={i}
                                  className="h-[9px] w-[5px] rounded-full"
                                  style={{
                                    background: "linear-gradient(90deg, hsl(220 8% 45%), hsl(220 10% 88%) 40%, hsl(220 8% 40%))",
                                    boxShadow: "0 1px 2px hsl(0 0% 0% / 0.5)",
                                  }}
                                />
                              ))}
                            </div>
                            {/* page */}
                            <div
                              className="relative overflow-hidden rounded-[11px] pt-2 pb-1 text-center"
                              style={{
                                background: "linear-gradient(175deg, hsl(0 0% 100%), hsl(220 14% 91%))",
                                boxShadow: "inset 0 1px 0 hsl(0 0% 100%), inset 0 -6px 10px -6px hsl(220 20% 40% / 0.45)",
                              }}
                            >
                              <div className="text-[7px] font-bold tracking-[0.15em] leading-none" style={{ color: "hsl(220 12% 45%)" }}>{top}</div>
                              <div
                                className="text-[26px] font-display font-extrabold leading-none my-[1px]"
                                style={{
                                  color: `hsl(${tone})`,
                                  textShadow: "0 1px 0 hsl(0 0% 100% / 0.8), 0 2px 3px hsl(0 0% 0% / 0.25)",
                                }}
                              >
                                {value}
                              </div>
                              <div className="text-[7px] font-bold tracking-[0.15em] leading-none" style={{ color: "hsl(220 12% 45%)" }}>{bottom}</div>
                              {/* page curl */}
                              <div
                                className="absolute bottom-0 right-0 h-4 w-4"
                                style={{
                                  background: "linear-gradient(135deg, hsl(220 16% 78%), hsl(0 0% 100%))",
                                  clipPath: "polygon(100% 0, 100% 100%, 0 100%)",
                                  boxShadow: "-2px -2px 4px hsl(0 0% 0% / 0.25)",
                                  borderTopLeftRadius: "3px",
                                }}
                              />
                              {/* gloss */}
                              <div
                                className="pointer-events-none absolute inset-0"
                                style={{ background: "linear-gradient(115deg, hsl(0 0% 100% / 0.55) 0%, transparent 45%)" }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}


                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-success/10 text-success">
              <CheckCircle2 className="h-5 w-5" />
              <p className="text-sm font-medium">You've completed every goal. Time to crush new ones!</p>
            </div>
          )}
          </>)}
        </div>
      </div>

      <Dialog open={!!completingGoal} onOpenChange={(o) => !o && setCompletingGoal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" /> Wrap up this goal
            </DialogTitle>
            <DialogDescription>
              How many hours did you spend on <span className="font-semibold text-foreground">{completingGoal?.title}</span>?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="hours">Estimated consumed hours</Label>
            <Input
              id="hours"
              type="number"
              min="0"
              step="0.5"
              autoFocus
              placeholder="e.g. 4.5"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") confirmComplete(); }}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCompletingGoal(null)}>Cancel</Button>
            <Button onClick={confirmComplete} disabled={saving || !hours}>
              {saving ? "Saving..." : "Mark complete 🎉"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
