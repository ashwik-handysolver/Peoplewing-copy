import { useEffect, useMemo, useState, Suspense, lazy } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Plus, Pencil, Trash2, Target, CheckCircle2, Circle, FolderKanban, TrendingUp, Info, Copy, List, LayoutGrid, ThumbsUp, Activity, Clock, BarChart3, ListChecks, Timer, CircleX } from "lucide-react";
import { format, isPast, isToday, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { useRole } from "@/hooks/useRole";
import { getGoalOutcome, outcomeStyles, computeGCR } from "@/lib/goalStatus";
import { fmtHours } from "@/lib/focusTasks";

// Charts pull in recharts (~100kb) — load them only when their tab is opened.
const GcrChart = lazy(() => import("@/components/GcrChart"));
const GoalWorkloadTab = lazy(() => import("@/components/GoalWorkloadTab"));
const AllTasksTab = lazy(() => import("@/components/AllTasksTab"));

const ChartFallback = () => (
  <div className="rounded-2xl border border-border bg-card p-10 flex justify-center">
    <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
  </div>
);


interface Goal {
  id: string;
  title: string;
  description: string | null;
  due_date: string;
  priority: string;
  status: string;
  assignee_id: string;
  created_by: string;
  project_id: string | null;
  completed_at: string | null;
  consumed_hours: number | null;
  estimated_hours: number | null;
}

interface Member { id: string; full_name: string; }
interface Project { id: string; name: string; description: string | null; color: string; created_by: string; }

const priorityStyles: Record<string, string> = {
  high: "bg-destructive/15 text-destructive border-destructive/30",
  medium: "bg-warning/15 text-warning border-warning/30",
  low: "bg-primary/15 text-primary border-primary/30",
};

const PROJECT_COLORS = ["#8B5CF6", "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#14B8A6", "#F97316"];

export default function GoalManagement() {
  const { user } = useAuth();
  const { isAdmin } = useRole();
  const { toast } = useToast();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);
  const [notCompletedTarget, setNotCompletedTarget] = useState<Goal | null>(null);
  const [filter, setFilter] = useState<"mine" | "all">("mine");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [goalView, setGoalView] = useState<"list" | "grid">("grid");
  const [page, setPage] = useState(1);
  const [gcrView, setGcrView] = useState<"cards" | "chart">("cards");
  const [expandedDesc, setExpandedDesc] = useState<Set<string>>(new Set());
  const [taskCounts, setTaskCounts] = useState<Record<string, number>>({});
  const [taskDialog, setTaskDialog] = useState<{
    open: boolean;
    goalId: string;
    title: string;
    tasks: { id: string; title: string; completed: boolean; completed_at: string | null; created_at: string; estimated_hours: number | null; actual_hours: number | null }[];
  }>({ open: false, goalId: "", title: "", tasks: [] });
  const PAGE_SIZE = 12;

  const toggleDesc = (id: string) => {
    setExpandedDesc((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const [form, setForm] = useState({
    title: "", description: "", due_date: "", priority: "medium", assignee_id: "", project_id: "none", estimated_hours: "",
  });

  // Project dialog
  const [projOpen, setProjOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteProject, setDeleteProject] = useState<Project | null>(null);
  const [projForm, setProjForm] = useState({ name: "", description: "", color: PROJECT_COLORS[0] });

  const loadTaskCounts = async (goalIds: string[]) => {
    if (!goalIds.length) { setTaskCounts({}); return; }
    const { data } = await supabase
      .from("focus_tasks" as any)
      .select("goal_id")
      .in("goal_id", goalIds);
    const counts: Record<string, number> = {};
    (data || []).forEach((t: any) => {
      if (t.goal_id) counts[t.goal_id] = (counts[t.goal_id] || 0) + 1;
    });
    setTaskCounts(counts);
  };

  const openTaskDialog = async (g: Goal) => {
    const { data } = await supabase
      .from("focus_tasks" as any)
      .select("id, title, completed, completed_at, created_at, estimated_hours, actual_hours")
      .eq("goal_id", g.id)
      .order("completed", { ascending: true })
      .order("created_at", { ascending: false });
    setTaskDialog({
      open: true,
      goalId: g.id,
      title: g.title,
      tasks: ((data as any) || []) as any[],
    });
  };

  const load = async () => {
    const [{ data: gs }, { data: ms }, { data: ps }] = await Promise.all([
      // Select only the columns this screen renders — smaller payload, faster parse.
      supabase
        .from("goals")
        .select("id,title,description,due_date,priority,status,assignee_id,created_by,project_id,completed_at,consumed_hours,estimated_hours")
        .order("created_at", { ascending: false }),
      supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      supabase.from("projects").select("id,name,description,color,created_by").order("created_at", { ascending: false }),
    ]);
    const goalList = (gs as Goal[]) || [];
    setGoals(goalList);
    setMembers((ms as Member[]) || []);
    setProjects((ps as Project[]) || []);
    loadTaskCounts(goalList.map((g) => g.id));
  };


  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: "", description: "", due_date: "", priority: "medium", assignee_id: "", project_id: "none", estimated_hours: "" });
    setOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setForm({
      title: g.title, description: g.description || "", due_date: g.due_date,
      priority: g.priority, assignee_id: g.assignee_id, project_id: g.project_id || "none",
      estimated_hours: g.estimated_hours != null ? String(g.estimated_hours) : "",
    });
    setOpen(true);
  };

  const openDuplicate = (g: Goal) => {
    setEditing(null);
    setForm({
      title: g.title, description: g.description || "", due_date: "",
      priority: g.priority, assignee_id: g.assignee_id, project_id: g.project_id || "none",
      estimated_hours: g.estimated_hours != null ? String(g.estimated_hours) : "",
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title || !form.due_date || !form.assignee_id) {
      toast({ title: "Missing fields", description: "Title, due date and assignee are required.", variant: "destructive" });
      return;
    }
    const project_id = form.project_id === "none" ? null : form.project_id;
    const estimated_hours = form.estimated_hours.trim() === "" ? null : Number(form.estimated_hours);
    if (estimated_hours != null && (Number.isNaN(estimated_hours) || estimated_hours < 0)) {
      toast({ title: "Invalid hours", description: "Estimated hours must be a positive number.", variant: "destructive" });
      return;
    }
    if (editing) {
      const isCreator = editing.created_by === user?.id;
      const payload: any = {
        title: form.title, description: form.description || null,
        priority: form.priority, assignee_id: form.assignee_id, project_id,
        estimated_hours,
      };
      if (isCreator || isAdmin) payload.due_date = form.due_date;
      const { error } = await supabase.from("goals").update(payload).eq("id", editing.id);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Goal updated" });
    } else {
      const { error } = await supabase.from("goals").insert({
        title: form.title, description: form.description || null,
        due_date: form.due_date, priority: form.priority,
        assignee_id: form.assignee_id, created_by: user?.id, project_id,
        estimated_hours,
      } as any);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Goal created" });
    }
    setOpen(false);
    load();
  };

  const remove = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("goals").delete().eq("id", deleteTarget.id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else toast({ title: "Goal deleted" });
    setDeleteTarget(null);
    load();
  };

  const approveGoal = async (g: Goal) => {
    const { error } = await supabase
      .from("goals")
      .update({
        status: "completed",
        completed_at: g.completed_at || new Date().toISOString(),
      } as any)
      .eq("id", g.id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Goal approved 🎉" });
    load();
  };

  const markNotCompleted = async () => {
    if (!notCompletedTarget) return;
    const { error } = await supabase
      .from("goals")
      .update({ status: "not_completed", completed_at: null } as any)
      .eq("id", notCompletedTarget.id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    setNotCompletedTarget(null);
    toast({ title: "Goal marked Not Completed" });
    load();
  };

  // Project handlers
  const openCreateProject = () => {
    setEditingProject(null);
    setProjForm({ name: "", description: "", color: PROJECT_COLORS[0] });
    setProjOpen(true);
  };
  const openEditProject = (p: Project) => {
    setEditingProject(p);
    setProjForm({ name: p.name, description: p.description || "", color: p.color });
    setProjOpen(true);
  };
  const saveProject = async () => {
    if (!projForm.name) {
      toast({ title: "Name required", variant: "destructive" }); return;
    }
    if (editingProject) {
      const { error } = await supabase.from("projects").update({
        name: projForm.name, description: projForm.description || null, color: projForm.color,
      }).eq("id", editingProject.id);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Project updated" });
    } else {
      const { error } = await supabase.from("projects").insert({
        name: projForm.name, description: projForm.description || null,
        color: projForm.color, created_by: user?.id,
      } as any);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Project created" });
    }
    setProjOpen(false);
    load();
  };
  const removeProject = async () => {
    if (!deleteProject) return;
    const { error } = await supabase.from("projects").delete().eq("id", deleteProject.id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else toast({ title: "Project deleted" });
    setDeleteProject(null);
    load();
  };

  const memberMap = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.full_name])) as Record<string, string>,
    [members],
  );
  const projectMap = useMemo(
    () => Object.fromEntries(projects.map((p) => [p.id, p])) as Record<string, Project>,
    [projects],
  );

  // Single pass over goals instead of chaining four filters on every render.
  const visible = useMemo(() => {
    return goals.filter((g) => {
      if (filter === "mine" && g.created_by !== user?.id) return false;
      if (projectFilter !== "all") {
        if (projectFilter === "none" ? !!g.project_id : g.project_id !== projectFilter) return false;
      }
      if (assigneeFilter !== "all" && g.assignee_id !== assigneeFilter) return false;
      if (statusFilter === "completed" && g.status !== "completed") return false;
      if (statusFilter === "not_completed" && g.status !== "not_completed") return false;
      if (statusFilter === "pending" && g.status !== "pending_approval") return false;
      if (statusFilter === "active" && (g.status === "completed" || g.status === "pending_approval" || g.status === "not_completed")) return false;
      return true;
    });
  }, [goals, filter, projectFilter, assigneeFilter, statusFilter, user?.id]);

  // Per-project aggregates computed once per data change, not per card render.
  const projectStats = useMemo(() => {
    const stats: Record<string, { count: number; done: number; hours: number }> = {};
    for (const g of goals) {
      if (!g.project_id) continue;
      const s = (stats[g.project_id] ||= { count: 0, done: 0, hours: 0 });
      s.count += 1;
      if (g.status === "completed") s.done += 1;
      s.hours += Number(g.consumed_hours) || 0;
    }
    return stats;
  }, [goals]);

  // Group goals by assignee once, then score each member.
  const gcrRows = useMemo(() => {
    const byUser = new Map<string, Goal[]>();
    for (const g of goals) {
      const list = byUser.get(g.assignee_id);
      if (list) list.push(g);
      else byUser.set(g.assignee_id, [g]);
    }
    return members
      .map((m) => {
        const userGoals = byUser.get(m.id) || [];
        return { member: m, gcr: computeGCR(userGoals), total: userGoals.length };
      })
      .filter((r) => r.total > 0)
      .sort((a, b) => b.gcr.rate - a.gcr.rate);
  }, [goals, members]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedVisible = useMemo(
    () => visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [visible, currentPage],
  );


  const goalTitleMap = useMemo(
    () => Object.fromEntries(goals.map((g) => [g.id, g.title])) as Record<string, string>,
    [goals],
  );

  useEffect(() => { setPage(1); }, [filter, projectFilter, assigneeFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground">Goal Management</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">Create projects, assign goals and track progress.</p>
        </div>
      </div>

      <Tabs defaultValue="goals" className="space-y-4">
        <TabsList>
          <TabsTrigger value="goals"><Target className="h-3.5 w-3.5 mr-1.5" /> Goals</TabsTrigger>
          <TabsTrigger value="projects"><FolderKanban className="h-3.5 w-3.5 mr-1.5" /> Projects</TabsTrigger>
          <TabsTrigger value="gcr"><TrendingUp className="h-3.5 w-3.5 mr-1.5" /> Users GCR</TabsTrigger>
          <TabsTrigger value="workload"><Activity className="h-3.5 w-3.5 mr-1.5" /> Workload</TabsTrigger>
          <TabsTrigger value="tasks"><ListChecks className="h-3.5 w-3.5 mr-1.5" /> All Tasks</TabsTrigger>
        </TabsList>


        <TabsContent value="goals" className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex gap-2 flex-wrap items-center">
              {(["mine", "all"] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={cn("text-xs font-medium px-3 py-1.5 rounded-full border transition-colors",
                    filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground")}>
                  {f === "mine" ? "Created by me" : "All goals"}
                </button>
              ))}
              <Select value={projectFilter} onValueChange={setProjectFilter}>
                <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All projects</SelectItem>
                  <SelectItem value="none">No project</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All users</SelectItem>
                  {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="pending">Pending Approval</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="not_completed">Not Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-full border border-border p-1">
                <button onClick={() => setGoalView("list")}
                  className={cn("text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5", goalView === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  <List className="h-3.5 w-3.5" /> List
                </button>
                <button onClick={() => setGoalView("grid")}
                  className={cn("text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5", goalView === "grid" ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  <LayoutGrid className="h-3.5 w-3.5" /> Grid
                </button>
              </div>
              <Button onClick={openCreate} className="gradient-primary text-primary-foreground">
                <Plus className="h-4 w-4 mr-1.5" /> New Goal
              </Button>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <Target className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No goals yet. Click &quot;New Goal&quot; to assign one.</p>
            </div>
          ) : (
            <div className={cn(goalView === "grid" ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" : "space-y-3")}>
              {pagedVisible.map((g) => {
                const done = g.status === "completed";
                const notCompleted = g.status === "not_completed";
                const canMarkNotCompleted = isAdmin && !done && !notCompleted && isPast(parseISO(g.due_date)) && !isToday(parseISO(g.due_date));
                const isCreator = g.created_by === user?.id;
                const canEdit = isCreator || isAdmin;
                const proj = g.project_id ? projectMap[g.project_id] : null;
                return (
                  <div key={g.id} className={cn("group relative rounded-2xl border bg-card/60 backdrop-blur-sm p-5 transition-all duration-300",
                    done ? "border-success/20 opacity-75" : "border-border hover:border-primary/25 hover:bg-card")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className={cn("h-2 w-2 rounded-full shrink-0 mt-1.5", done ? "bg-success" : "bg-muted-foreground/30")} />
                        <p className={cn("min-w-0 break-words font-medium text-sm text-foreground leading-snug", done && "line-through text-muted-foreground")}>{g.title}</p>
                      </div>
                      <div className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                        <TooltipProvider delayDuration={200}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="sm" onClick={() => openDuplicate(g)} className="h-7 w-7 p-0">
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Duplicate</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <Button variant="ghost" size="sm" disabled={!canEdit} onClick={() => openEdit(g)} className="h-7 w-7 p-0">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" disabled={!canEdit} onClick={() => setDeleteTarget(g)} className="h-7 w-7 p-0 text-destructive hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {(g.status === "pending_approval" && canEdit || canMarkNotCompleted) && (
                      <div className="mt-2 ml-4 flex flex-wrap items-center gap-1">
                        {g.status === "pending_approval" && canEdit && (
                          <TooltipProvider delayDuration={200}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button variant="ghost" size="sm" onClick={() => approveGoal(g)} className="h-7 px-2 text-success hover:text-success hover:bg-success/10">
                                  <ThumbsUp className="h-3.5 w-3.5 mr-1" />
                                  <span className="text-[11px] font-semibold">Approve</span>
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Approve completion</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                        {canMarkNotCompleted && (
                          <TooltipProvider delayDuration={200}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button variant="ghost" size="sm" onClick={() => setNotCompletedTarget(g)} className="h-7 px-2 text-destructive hover:text-destructive hover:bg-destructive/10">
                                  <CircleX className="h-3.5 w-3.5 mr-1" />
                                  <span className="text-[11px] font-semibold">Not Completed</span>
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Finalize as not completed</TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                      <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border", priorityStyles[g.priority])}>
                        {g.priority}
                      </span>
                      {(() => {
                        const o = getGoalOutcome(g);
                        if (o === "active") return null;
                        const s = outcomeStyles[o];
                        return <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border", s.className)}>{s.label}</span>;
                      })()}
                      {proj && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1"
                          style={{ borderColor: `${proj.color}30`, color: proj.color, background: `${proj.color}12` }}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: proj.color }} />
                          {proj.name}
                        </span>
                      )}
                    </div>
                    {g.description && (
                      <button
                        type="button"
                        onClick={() => toggleDesc(g.id)}
                        className="text-left w-full mt-3 group/desc"
                      >
                        <p className={cn(
                          "text-xs text-muted-foreground leading-relaxed transition-all",
                          goalView === "grid" && !expandedDesc.has(g.id) ? "line-clamp-2" : "line-clamp-none"
                        )}>
                          {g.description}
                        </p>
                        {goalView === "grid" && (
                          <span className="text-[10px] text-primary mt-1 inline-flex items-center gap-0.5 group-hover/desc:underline">
                            {expandedDesc.has(g.id) ? "Show less" : "Show more"}
                          </span>
                        )}
                      </button>
                    )}
                    <div className="mt-4 pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="truncate max-w-[140px]">{memberMap[g.assignee_id] || "Unknown"}</span>
                        <span className="h-0.5 w-0.5 rounded-full bg-muted-foreground/40" />
                        <span>{format(new Date(g.due_date), "MMM dd, yyyy")}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openTaskDialog(g)}
                          className={cn(
                            "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border transition-colors",
                            taskCounts[g.id] ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15" : "border-border text-muted-foreground hover:text-foreground"
                          )}
                          title={taskCounts[g.id] ? `${taskCounts[g.id]} task${taskCounts[g.id] === 1 ? "" : "s"}` : "No tasks"}
                        >
                          <ListChecks className="h-3 w-3" />
                          {taskCounts[g.id] || 0}
                        </button>
                        {(g.estimated_hours != null || (done && g.consumed_hours != null)) && (
                          <span className="flex items-center gap-1 text-[11px] font-medium text-foreground">
                            <Clock className="h-3 w-3 text-muted-foreground" />
                            {done
                              ? g.consumed_hours != null
                                ? `${g.consumed_hours}${g.estimated_hours != null ? ` / ${g.estimated_hours}` : ""}h`
                                : `${g.estimated_hours}h`
                              : `Est. ${g.estimated_hours}h`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {visible.length > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted-foreground">
                Showing {(currentPage - 1) * PAGE_SIZE + 1}-{Math.min(currentPage * PAGE_SIZE, visible.length)} of {visible.length}
              </p>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="sm" className="h-8" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                <span className="text-xs text-muted-foreground px-2">Page {currentPage} of {totalPages}</span>
                <Button variant="outline" size="sm" className="h-8" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</Button>
              </div>
            </div>
          )}
        </TabsContent>


        <TabsContent value="projects" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={openCreateProject} className="gradient-primary text-primary-foreground">
              <Plus className="h-4 w-4 mr-1.5" /> New Project
            </Button>
          </div>
          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <FolderKanban className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No projects yet. Create one to group your goals.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {projects.map((p) => {
                const stats = projectStats[p.id] || { count: 0, done: 0, hours: 0 };
                const count = stats.count;
                const done = stats.done;
                const pct = count === 0 ? 0 : Math.round((done / count) * 100);
                const hours = stats.hours;

                const canEdit = p.created_by === user?.id || isAdmin;
                return (
                  <div key={p.id} className="rounded-xl border border-border bg-card p-4 relative overflow-hidden">
                    <div className="absolute top-0 left-0 right-0 h-1" style={{ background: p.color }} />
                    <div className="flex items-start justify-between gap-2 mt-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                        <p className="font-semibold text-foreground truncate">{p.name}</p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button variant="ghost" size="sm" disabled={!canEdit} onClick={() => openEditProject(p)} className="h-7 w-7 p-0">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" disabled={!canEdit} onClick={() => setDeleteProject(p)} className="h-7 w-7 p-0 text-destructive hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {p.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.description}</p>}
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                        <span>{done} / {count} done</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: p.color }} />
                      </div>
                      <div className="mt-3 flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Hours consumed</span>
                        <span className="font-semibold text-foreground">⏱ {hours}h</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="gcr" className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="right" className="max-w-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-foreground">Goal Completion Rate (GCR)</p>
                    <p>GCR is calculated only from <b>judged</b> goals (completed, overdue, or marked not completed). Active goals are excluded.</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li><span className="text-success font-semibold">On Time</span> — completed on or before due date (+100 pts)</li>
                      <li><span className="text-warning font-semibold">Late</span> — completed after due date (+50 pts)</li>
                      <li><span className="text-destructive font-semibold">Overdue</span> — still incomplete past due date (-50 pts)</li>
                      <li><span className="text-destructive font-semibold">Not Completed</span> — finalized by an admin with the same -50 pts</li>
                    </ul>
                    <p>The final rate is the average score, capped between 0% and 100%.</p>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <span>Hover to learn how GCR is calculated</span>
            </div>
            <div className="flex gap-1 rounded-full border border-border p-1 bg-muted/40">
              <button
                onClick={() => setGcrView("cards")}
                className={cn("inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full transition-colors",
                  gcrView === "cards" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
              <button
                onClick={() => setGcrView("chart")}
                className={cn("inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full transition-colors",
                  gcrView === "chart" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                <BarChart3 className="h-3.5 w-3.5" /> Chart
              </button>
            </div>
          </div>
          {(() => {
            const rows = gcrRows;

            if (rows.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed border-border p-10 text-center">
                  <TrendingUp className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">No goals assigned to users yet.</p>
                </div>
              );
            }

            if (gcrView === "chart") {
              return (
                <Suspense fallback={<ChartFallback />}>
                  <GcrChart
                    data={rows.map((r) => ({
                      name: r.member.full_name,
                      rate: r.gcr.rate,
                      total: r.total,
                      judged: r.gcr.judged,
                      onTime: r.gcr.onTime,
                      late: r.gcr.late,
                      overdue: r.gcr.overdue,
                    }))}
                  />
                </Suspense>
              );
            }


            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {rows.map(({ member, gcr, total }) => {
                  const color =
                    gcr.rate >= 80 ? "hsl(var(--success))" :
                    gcr.rate >= 50 ? "hsl(var(--warning))" :
                    "hsl(var(--destructive))";
                  const uid = `gcr-${member.id}`;
                  const dash = (gcr.rate / 100) * 163.4;
                  return (
                    <div key={member.id} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center gap-3">
                        {/* 3D dial */}
                        <div
                          className="relative h-[68px] w-[68px] shrink-0 rounded-full"
                          style={{
                            background: "linear-gradient(145deg, hsl(var(--muted)), hsl(var(--card)))",
                            boxShadow: `inset 0 2px 4px hsl(var(--foreground) / 0.12), inset 0 -2px 4px hsl(var(--background) / 0.6), 0 6px 12px -6px ${color.replace(")", " / 0.55)")}`,
                          }}
                        >
                          <svg viewBox="0 0 68 68" className="absolute inset-0 h-full w-full -rotate-90">
                            <defs>
                              <linearGradient id={`${uid}-arc`} x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor={color} stopOpacity="1" />
                                <stop offset="55%" stopColor={color} stopOpacity="0.82" />
                                <stop offset="100%" stopColor={color} stopOpacity="1" />
                              </linearGradient>
                              <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
                                <feDropShadow dx="0" dy="1.2" stdDeviation="1.4" floodColor={color} floodOpacity="0.55" />
                              </filter>
                            </defs>
                            {/* track groove */}
                            <circle cx="34" cy="34" r="26" stroke="hsl(var(--foreground) / 0.10)" strokeWidth="8" fill="none" />
                            <circle cx="34" cy="34" r="26" stroke="hsl(var(--background) / 0.55)" strokeWidth="3" fill="none" />
                            {/* dark base of the arc for depth */}
                            <circle cx="34" cy="34" r="26" stroke="hsl(var(--foreground) / 0.25)" strokeWidth="7.5" fill="none"
                              strokeLinecap="round" strokeDasharray={`${dash} 163.4`} transform="translate(0,1.2)" />
                            {/* main arc */}
                            <circle cx="34" cy="34" r="26" stroke={`url(#${uid}-arc)`} strokeWidth="7" fill="none"
                              strokeLinecap="round" strokeDasharray={`${dash} 163.4`} filter={`url(#${uid}-glow)`} />
                            {/* top highlight on the arc */}
                            <circle cx="34" cy="34" r="27.4" stroke="hsl(0 0% 100% / 0.35)" strokeWidth="1.4" fill="none"
                              strokeLinecap="round" strokeDasharray={`${Math.max(0, dash - 4)} 163.4`} />
                          </svg>
                          {/* glossy inner cap */}
                          <div
                            className="absolute inset-[9px] rounded-full flex flex-col items-center justify-center"
                            style={{
                              background: "linear-gradient(160deg, hsl(var(--card)), hsl(var(--muted) / 0.7))",
                              boxShadow: "inset 0 1px 1px hsl(0 0% 100% / 0.18), 0 3px 6px -3px hsl(var(--foreground) / 0.35)",
                            }}
                          >
                            <span className="text-sm font-display font-bold text-foreground leading-none drop-shadow-sm">{gcr.rate}</span>
                            <span className="text-[8px] text-muted-foreground font-semibold tracking-wide">GCR</span>
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-foreground truncate">{member.full_name}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{total} goal{total === 1 ? "" : "s"} · {gcr.judged} judged</p>
                          <div className="flex gap-2 mt-1.5 text-[10px] text-muted-foreground flex-wrap">
                            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-success" /><b className="text-foreground">{gcr.onTime}</b> on time</span>
                            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warning" /><b className="text-foreground">{gcr.late}</b> late</span>
                            <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-destructive" /><b className="text-foreground">{gcr.overdue}</b> overdue</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );

          })()}
        </TabsContent>

        <TabsContent value="workload" className="space-y-4">
          <Suspense fallback={<ChartFallback />}>
            <GoalWorkloadTab goals={goals} members={members} />
          </Suspense>

        </TabsContent>

        <TabsContent value="tasks" className="space-y-4">
          <Suspense fallback={<ChartFallback />}>
            <AllTasksTab members={members} goalTitles={goalTitleMap} />
          </Suspense>
        </TabsContent>
      </Tabs>


      {/* Goal dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit Goal" : "New Goal"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Ship Q4 onboarding revamp" />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>
            <div className="space-y-2">
              <Label>Project (optional)</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Due Date {editing && editing.created_by !== user?.id && !isAdmin && <span className="text-[10px] text-muted-foreground">(locked)</span>}</Label>
                <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  disabled={!!editing && editing.created_by !== user?.id && !isAdmin} />
              </div>
              <div className="space-y-2">
                <Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Assign to</Label>
              <Select value={form.assignee_id} onValueChange={(v) => setForm({ ...form, assignee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select a member" /></SelectTrigger>
                <SelectContent>
                  {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Estimated Hours (optional)</Label>
              <Input
                type="number"
                min="0"
                step="0.5"
                value={form.estimated_hours}
                onChange={(e) => setForm({ ...form, estimated_hours: e.target.value })}
                placeholder="e.g. 8"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Project dialog */}
      <Dialog open={projOpen} onOpenChange={setProjOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editingProject ? "Edit Project" : "New Project"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={projForm.name} onChange={(e) => setProjForm({ ...projForm, name: e.target.value })} placeholder="e.g. Q4 Launch" />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Textarea value={projForm.description} onChange={(e) => setProjForm({ ...projForm, description: e.target.value })} rows={3} />
            </div>
            <div className="space-y-2">
              <Label>Color</Label>
              <div className="flex gap-2 flex-wrap">
                {PROJECT_COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setProjForm({ ...projForm, color: c })}
                    className={cn("h-8 w-8 rounded-full border-2 transition-all", projForm.color === c ? "border-foreground scale-110" : "border-transparent")}
                    style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProjOpen(false)}>Cancel</Button>
            <Button onClick={saveProject}>{editingProject ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this goal?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove &quot;{deleteTarget?.title}&quot;.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!notCompletedTarget} onOpenChange={(o) => !o && setNotCompletedTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark this goal Not Completed?</AlertDialogTitle>
            <AlertDialogDescription>
              This finalizes &quot;{notCompletedTarget?.title}&quot; as Not Completed. Its GCR score remains the same as overdue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={markNotCompleted}>Mark Not Completed</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteProject} onOpenChange={(o) => !o && setDeleteProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>Goals will remain but become unlinked from &quot;{deleteProject?.name}&quot;.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={removeProject}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Task list dialog */}
      <Dialog open={taskDialog.open} onOpenChange={(o) => setTaskDialog((d) => ({ ...d, open: o }))}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="leading-snug">Tasks for &quot;{taskDialog.title}&quot;</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2 pr-1">
            {taskDialog.tasks.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No tasks linked to this goal yet.</p>
            ) : (
              <div className="space-y-2">
                {taskDialog.tasks.map((t) => (
                  <div key={t.id} className="flex items-start gap-3 p-3 rounded-xl border border-border bg-card/60">
                    {t.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium", t.completed && "line-through text-muted-foreground")}>{t.title}</p>
                      <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {t.completed ? "Completed" : "Created"} {format(new Date(t.completed ? t.completed_at : t.created_at), "MMM dd, yyyy")}
                        </span>
                        {(t.estimated_hours != null || t.actual_hours != null) && (
                          <span className="inline-flex items-center gap-1">
                            <Timer className="h-3 w-3" />
                            {t.actual_hours != null ? `${fmtHours(t.actual_hours)}` : "—"}
                            {t.estimated_hours != null ? <span>/ {fmtHours(t.estimated_hours)}</span> : null}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTaskDialog((d) => ({ ...d, open: false }))}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
