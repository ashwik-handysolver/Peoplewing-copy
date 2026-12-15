import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRole } from "@/hooks/useRole";
import {
  Radar,
  Circle,
  Calendar as CalendarIcon,
  Users,
  Settings2,
  Eye,
  EyeOff,
  Plane,
  Target,
} from "lucide-react";
import { format, isPast, isToday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useTeamEnergy } from "@/hooks/useTodayEnergy";
import { ENERGY_META } from "@/lib/energy";

interface Member {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  position: string | null;
}
interface Task {
  id: string;
  user_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  created_at: string;
  goal_id: string | null;
}
interface LeaveInfo {
  isHalfDay: boolean;
  halfDayPeriod: string | null;
}

export default function TeamFocus() {
  const { isAdmin } = useRole();
  const { toast } = useToast();
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [onLeave, setOnLeave] = useState<Record<string, LeaveInfo>>({});
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());
  const [goalMap, setGoalMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = async () => {
    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("user_id, role")
      .eq("role", "employee");
    const ids = Array.from(new Set((roleRows || []).map((r: any) => r.user_id)));
    if (ids.length === 0) {
      setMembers([]);
      setTasks([]);
      setOnLeave({});
      setLoading(false);
      return;
    }
    const today = format(new Date(), "yyyy-MM-dd");
    const [profilesRes, tasksRes, leaveRes, visibleRes, goalsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url, position, is_active")
        .in("id", ids)
        .eq("is_active", true),
      supabase
        .from("focus_tasks" as any)
        .select("id, user_id, title, due_date, completed, created_at, goal_id")
        .in("user_id", ids),
      supabase
        .from("leave_requests")
        .select("user_id, start_date, end_date, status, is_half_day, half_day_period")
        .in("user_id", ids)
        .eq("status", "approved")
        .lte("start_date", today)
        .gte("end_date", today),
      supabase.from("focus_hidden_users" as any).select("user_id"),
      supabase.from("goals").select("id, title").in("assignee_id", ids),
    ]);
    setMembers((profilesRes.data as any) || []);
    setTasks((tasksRes.data as any) || []);
    const leaveMap: Record<string, LeaveInfo> = {};
    ((leaveRes.data as any) || []).forEach((l: any) => {
      leaveMap[l.user_id] = {
        isHalfDay: !!l.is_half_day,
        halfDayPeriod: l.half_day_period || null,
      };
    });
    setOnLeave(leaveMap);
    setVisibleIds(new Set(((visibleRes.data as any) || []).map((h: any) => h.user_id)));
    const gMap: Record<string, string> = {};
    ((goalsRes.data as any) || []).forEach((g: any) => {
      gMap[g.id] = g.title;
    });
    setGoalMap(gMap);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const tasksByUser = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach((t) => {
      if (!map[t.user_id]) map[t.user_id] = [];
      map[t.user_id].push(t);
    });
    Object.values(map).forEach((list) =>
      list.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return 0;
      })
    );
    return map;
  }, [tasks]);

  const visibleMembers = useMemo(() => {
    return [...members]
      .filter((m) => visibleIds.has(m.id))
      .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
  }, [members, visibleIds]);

  const visibleIdsList = useMemo(() => visibleMembers.map((m) => m.id), [visibleMembers]);
  const energyMap = useTeamEnergy(visibleIdsList);


  const toggleVisible = async (userId: string, show: boolean) => {
    if (show) {
      const { error } = await supabase
        .from("focus_hidden_users" as any)
        .insert({ user_id: userId });
      if (error) {
        toast({ title: "Couldn't show", description: error.message, variant: "destructive" });
        return;
      }
      setVisibleIds((s) => new Set(s).add(userId));
    } else {
      const { error } = await supabase
        .from("focus_hidden_users" as any)
        .delete()
        .eq("user_id", userId);
      if (error) {
        toast({ title: "Couldn't hide", description: error.message, variant: "destructive" });
        return;
      }
      setVisibleIds((s) => {
        const n = new Set(s);
        n.delete(userId);
        return n;
      });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
            Team Focus
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            What every team member is shipping this week.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/60 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            {visibleMembers.length} team member{visibleMembers.length === 1 ? "" : "s"}
          </div>
          {isAdmin && (
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DialogTrigger asChild>
                <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-medium hover:bg-primary hover:text-primary-foreground transition-colors">
                  <Settings2 className="h-3.5 w-3.5" />
                  Visibility
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Focus visibility</DialogTitle>
                  <DialogDescription>
                    Only team members toggled on here appear on the Team Focus grid.
                  </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-y-auto space-y-1 -mx-2 px-2">
                  {[...members].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "")).map((m) => {
                    const isVisible = visibleIds.has(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-muted/40"
                      >
                        <div className="h-8 w-8 rounded-full overflow-hidden shrink-0">
                          {m.avatar_url ? (
                            <img src={m.avatar_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="h-full w-full gradient-primary text-primary-foreground flex items-center justify-center text-xs font-semibold">
                              {(m.full_name || "?").charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {m.full_name || "Team member"}
                          </p>
                          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                            {isVisible ? (
                              <>
                                <Eye className="h-3 w-3" /> Visible
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" /> Hidden
                              </>
                            )}
                          </p>
                        </div>
                        <Switch
                          checked={isVisible}
                          onCheckedChange={(v) => toggleVisible(m.id, v)}
                        />
                      </div>
                    );
                  })}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : visibleMembers.length === 0 ? (
        <div className="card-3d-static rounded-2xl p-12 text-center">
          <p className="text-muted-foreground">No team members found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleMembers.map((m) => {
            const list = tasksByUser[m.id] || [];
            const active = list.filter((t) => !t.completed);
            const leaveInfo = onLeave[m.id];
            const isOnLeave = !!leaveInfo;
            const halfDayLabel =
              leaveInfo?.isHalfDay && leaveInfo.halfDayPeriod === "first_half"
                ? "1st half"
                : leaveInfo?.isHalfDay && leaveInfo.halfDayPeriod === "second_half"
                ? "2nd half"
                : null;
            const mood = energyMap[m.id];
            const moodMeta = mood ? ENERGY_META[mood] : null;
            return (
              <article
                key={m.id}
                className={cn(
                  "card-3d-static rounded-2xl p-5 flex flex-col gap-4 transition-all relative overflow-hidden",
                  moodMeta && !isOnLeave && moodMeta.border,
                  moodMeta && !isOnLeave && "border",
                  isOnLeave
                    ? "grayscale opacity-80"
                    : "hover:shadow-lg hover:shadow-primary/5"
                )}
                style={moodMeta && !isOnLeave ? { boxShadow: `0 0 0 1px ${moodMeta.ring}33, 0 8px 24px -12px ${moodMeta.ring}55` } : undefined}
              >
                {moodMeta && !isOnLeave && (
                  <div className={cn("pointer-events-none absolute inset-0 opacity-60", moodMeta.tint)} aria-hidden />
                )}
                <header className="relative flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div className={cn(
                      "h-12 w-12 rounded-full overflow-hidden",
                      !moodMeta && "ring-2 ring-primary/20"
                    )}
                    style={moodMeta ? { boxShadow: `0 0 0 2px ${moodMeta.ring}, 0 0 14px ${moodMeta.ring}88` } : undefined}
                    >
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full gradient-primary text-primary-foreground flex items-center justify-center font-semibold">
                          {(m.full_name || "?").charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    {moodMeta && (
                      <span
                        className={cn(
                          "absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-background border border-border/60 flex items-center justify-center text-sm leading-none shadow-md",
                          moodMeta.emojiAnim
                        )}
                        title={moodMeta.label}
                      >
                        {moodMeta.emoji}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-display font-semibold text-foreground truncate">
                        {m.full_name || "Team member"}
                      </h3>
                      {isOnLeave && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-foreground/10 text-foreground">
                          <Plane className="h-2.5 w-2.5" />
                          {halfDayLabel ? `On leave · ${halfDayLabel}` : "On leave"}
                        </span>
                      )}
                      {moodMeta && !isOnLeave && (
                        <span className={cn(
                          "inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full",
                          moodMeta.chip
                        )}>
                          <span className={moodMeta.emojiAnim}>{moodMeta.emoji}</span>
                          {moodMeta.label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {m.position || "Team member"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold font-display text-foreground leading-none">
                      {active.length}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">
                      Active
                    </p>
                  </div>
                </header>

                <div className="relative h-px bg-border/60" />

                {active.length === 0 ? (
                  <div className="relative py-6 text-center">
                    <p className="text-xs text-muted-foreground italic">No open focus tasks</p>
                  </div>
                ) : (
                  <ul className="relative space-y-1.5">
                    {active.map((t) => {
                      const due = t.due_date ? parseISO(t.due_date) : null;
                      const overdue = due && isPast(due) && !isToday(due);
                      const dueToday = due && isToday(due);
                      return (
                        <li
                          key={t.id}
                          className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 bg-background/40 border border-border/40"
                        >
                          <Circle className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-foreground">{t.title}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                              {due && (
                                <p
                                  className={cn(
                                    "text-[11px] flex items-center gap-1",
                                    overdue
                                      ? "text-destructive"
                                      : dueToday
                                      ? "text-warning"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  <CalendarIcon className="h-2.5 w-2.5" />
                                  {overdue ? "Overdue · " : dueToday ? "Today · " : ""}
                                  {format(due, "MMM d")}
                                </p>
                              )}
                              <p className="text-[11px] text-muted-foreground/70 flex items-center gap-1">
                                <span className="text-[10px]">Created</span>
                                {format(parseISO(t.created_at), "MMM d")}
                              </p>
                              {t.goal_id && goalMap[t.goal_id] && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">
                                  <Target className="h-2.5 w-2.5" />
                                  {goalMap[t.goal_id]}
                                </span>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
