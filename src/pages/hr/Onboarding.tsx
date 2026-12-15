import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Plus, Trash2, Pencil, ListChecks, UserPlus, CheckCircle2, Clock, X,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { format } from "date-fns";

interface Template {
  id: string; name: string; description: string | null;
}
interface TemplateTask {
  id: string; template_id: string; title: string; description: string | null; sort_order: number;
}
interface Profile { id: string; full_name: string; email: string; is_active: boolean; }
interface Assignment {
  id: string; user_id: string; template_name: string; assigned_at: string; completed_at: string | null;
}

export default function Onboarding() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [taskMap, setTaskMap] = useState<Record<string, TemplateTask[]>>({});
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentProgress, setAssignmentProgress] = useState<Record<string, { done: number; total: number }>>({});

  // Template editor state
  const [editing, setEditing] = useState<Template | null>(null);
  const [openTemplateDialog, setOpenTemplateDialog] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplTasks, setTplTasks] = useState<{ id?: string; title: string; description: string }[]>([]);

  // Assign state
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTemplateId, setAssignTemplateId] = useState<string>("");
  const [assignUserId, setAssignUserId] = useState<string>("");

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    const [tRes, ttRes, pRes, aRes] = await Promise.all([
      (supabase as any).from("onboarding_templates").select("*").order("created_at", { ascending: false }),
      (supabase as any).from("onboarding_template_tasks").select("*").order("sort_order", { ascending: true }),
      supabase.from("profiles").select("id, full_name, email, is_active").eq("is_active", true).order("full_name"),
      (supabase as any).from("onboarding_assignments").select("*").order("assigned_at", { ascending: false }),
    ]);
    setTemplates(tRes.data || []);
    const tm: Record<string, TemplateTask[]> = {};
    (ttRes.data || []).forEach((t: TemplateTask) => {
      (tm[t.template_id] ||= []).push(t);
    });
    setTaskMap(tm);
    setProfiles((pRes.data || []) as Profile[]);
    setAssignments(aRes.data || []);

    // Load progress for each assignment
    const ids = (aRes.data || []).map((a: any) => a.id);
    if (ids.length) {
      const { data: at } = await (supabase as any)
        .from("onboarding_assignment_tasks")
        .select("assignment_id, is_completed")
        .in("assignment_id", ids);
      const prog: Record<string, { done: number; total: number }> = {};
      (at || []).forEach((t: any) => {
        prog[t.assignment_id] ||= { done: 0, total: 0 };
        prog[t.assignment_id].total++;
        if (t.is_completed) prog[t.assignment_id].done++;
      });
      setAssignmentProgress(prog);
    }
  };

  const openNewTemplate = () => {
    setEditing(null);
    setTplName(""); setTplDesc(""); setTplTasks([{ title: "", description: "" }]);
    setOpenTemplateDialog(true);
  };

  const openEditTemplate = (t: Template) => {
    setEditing(t);
    setTplName(t.name); setTplDesc(t.description || "");
    const existing = (taskMap[t.id] || []).map((x) => ({ id: x.id, title: x.title, description: x.description || "" }));
    setTplTasks(existing.length ? existing : [{ title: "", description: "" }]);
    setOpenTemplateDialog(true);
  };

  const saveTemplate = async () => {
    if (!tplName.trim()) { toast({ title: "Name required", variant: "destructive" }); return; }
    const cleanTasks = tplTasks.filter((t) => t.title.trim());
    if (cleanTasks.length === 0) { toast({ title: "Add at least one task", variant: "destructive" }); return; }

    let templateId = editing?.id;
    if (editing) {
      const { error } = await (supabase as any)
        .from("onboarding_templates")
        .update({ name: tplName, description: tplDesc })
        .eq("id", editing.id);
      if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
      // Replace tasks
      await (supabase as any).from("onboarding_template_tasks").delete().eq("template_id", editing.id);
    } else {
      const { data, error } = await (supabase as any)
        .from("onboarding_templates")
        .insert({ name: tplName, description: tplDesc, created_by: user!.id })
        .select().single();
      if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
      templateId = data.id;
    }

    const toInsert = cleanTasks.map((t, i) => ({
      template_id: templateId, title: t.title, description: t.description || null, sort_order: i,
    }));
    const { error: tErr } = await (supabase as any).from("onboarding_template_tasks").insert(toInsert);
    if (tErr) return toast({ title: "Error", description: tErr.message, variant: "destructive" });

    toast({ title: editing ? "Template updated" : "Template created" });
    setOpenTemplateDialog(false);
    loadAll();
  };

  const deleteTemplate = async (id: string) => {
    if (!confirm("Delete this template?")) return;
    const { error } = await (supabase as any).from("onboarding_templates").delete().eq("id", id);
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
    toast({ title: "Template deleted" });
    loadAll();
  };

  const assignToUser = async () => {
    if (!assignTemplateId || !assignUserId) {
      toast({ title: "Select a template and user", variant: "destructive" });
      return;
    }
    const template = templates.find((t) => t.id === assignTemplateId);
    const tasks = taskMap[assignTemplateId] || [];
    if (!template || tasks.length === 0) {
      toast({ title: "Template has no tasks", variant: "destructive" });
      return;
    }
    const { data: a, error } = await (supabase as any)
      .from("onboarding_assignments")
      .insert({
        user_id: assignUserId,
        template_id: assignTemplateId,
        template_name: template.name,
        assigned_by: user!.id,
      })
      .select().single();
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });

    const taskRows = tasks.map((t, i) => ({
      assignment_id: a.id,
      title: t.title,
      description: t.description,
      sort_order: i,
    }));
    await (supabase as any).from("onboarding_assignment_tasks").insert(taskRows);

    toast({ title: "Checklist assigned" });
    setAssignOpen(false);
    setAssignTemplateId(""); setAssignUserId("");
    loadAll();
  };

  const deleteAssignment = async (id: string) => {
    if (!confirm("Remove this assignment?")) return;
    const { error } = await (supabase as any).from("onboarding_assignments").delete().eq("id", id);
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold font-display text-foreground">Onboarding</h1>
          <p className="text-sm text-muted-foreground">Manage checklist templates and user assignments</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={openNewTemplate}><Plus className="h-4 w-4 mr-1" /> New Template</Button>
          <Button variant="secondary" onClick={() => setAssignOpen(true)}>
            <UserPlus className="h-4 w-4 mr-1" /> Assign
          </Button>
        </div>
      </div>

      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="space-y-3 mt-4">
          {templates.length === 0 && (
            <p className="text-sm text-muted-foreground">No templates yet. Create your first one.</p>
          )}
          {templates.map((t) => (
            <div key={t.id} className="glow-card rounded-xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <ListChecks className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{t.name}</p>
                    {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
                    <p className="text-xs text-muted-foreground mt-1">{(taskMap[t.id] || []).length} tasks</p>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button size="icon" variant="ghost" onClick={() => openEditTemplate(t)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => deleteTemplate(t.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="assignments" className="space-y-3 mt-4">
          {assignments.length === 0 && (
            <p className="text-sm text-muted-foreground">No assignments yet.</p>
          )}
          {assignments.map((a) => {
            const profile = profiles.find((p) => p.id === a.user_id);
            const prog = assignmentProgress[a.id] || { done: 0, total: 0 };
            const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
            return (
              <div key={a.id} className="glow-card rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-foreground">{profile?.full_name || "Unknown user"}</p>
                      <span className="text-xs text-muted-foreground">· {a.template_name}</span>
                      {a.completed_at ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-success/15 text-success flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Completed
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-warning/15 text-warning flex items-center gap-1">
                          <Clock className="h-3 w-3" /> In progress
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Assigned {format(new Date(a.assigned_at), "MMM dd, yyyy")}
                      {a.completed_at && ` · Completed ${format(new Date(a.completed_at), "MMM dd, yyyy")}`}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <Progress value={pct} className="h-1.5 flex-1 max-w-xs" />
                      <span className="text-xs text-muted-foreground">{prog.done}/{prog.total}</span>
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => deleteAssignment(a.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </TabsContent>
      </Tabs>

      {/* Template dialog */}
      <Dialog open={openTemplateDialog} onOpenChange={setOpenTemplateDialog}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Template" : "New Template"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="e.g. New Hire Onboarding" />
            </div>
            <div className="space-y-2">
              <Label>Description (optional)</Label>
              <Textarea value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} rows={2} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Tasks</Label>
                <Button size="sm" variant="ghost" onClick={() => setTplTasks([...tplTasks, { title: "", description: "" }])}>
                  <Plus className="h-4 w-4 mr-1" /> Add task
                </Button>
              </div>
              <div className="space-y-2">
                {tplTasks.map((t, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-lg border border-border p-3">
                    <span className="text-xs font-semibold text-muted-foreground mt-2">{i + 1}.</span>
                    <div className="flex-1 space-y-2">
                      <Input
                        placeholder="Task title"
                        value={t.title}
                        onChange={(e) => {
                          const next = [...tplTasks]; next[i] = { ...next[i], title: e.target.value }; setTplTasks(next);
                        }}
                      />
                      <Textarea
                        rows={2}
                        placeholder="Description (optional)"
                        value={t.description}
                        onChange={(e) => {
                          const next = [...tplTasks]; next[i] = { ...next[i], description: e.target.value }; setTplTasks(next);
                        }}
                      />
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => setTplTasks(tplTasks.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpenTemplateDialog(false)}>Cancel</Button>
            <Button onClick={saveTemplate}>{editing ? "Save changes" : "Create template"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign checklist</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Template</Label>
              <Select value={assignTemplateId} onValueChange={setAssignTemplateId}>
                <SelectTrigger><SelectValue placeholder="Choose template" /></SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>User</Label>
              <Select value={assignUserId} onValueChange={setAssignUserId}>
                <SelectTrigger><SelectValue placeholder="Choose user" /></SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button onClick={assignToUser}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
