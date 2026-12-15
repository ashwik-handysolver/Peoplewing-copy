import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { Users2, ClipboardList, BarChart3, Plus, Trash2, ExternalLink, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Profile { id: string; full_name: string; email: string; is_active: boolean; }
interface Group { id: string; name: string; description: string | null; }
interface Member { id: string; group_id: string; user_id: string; }
interface Review {
  id: string; title: string; description: string | null; form_url: string;
  frequency: "monthly" | "quarterly" | "half_yearly" | "yearly";
  review_type: "self" | "peer";
  group_id: string; start_date: string; end_date: string; created_at: string;
}

const freqLabel: Record<string, string> = {
  monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-Yearly", yearly: "Yearly",
};

export default function PerformanceReviews() {
  const { user } = useAuth();
  const [tab, setTab] = useState("groups");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [progress, setProgress] = useState<Record<string, { total: number; done: number }>>({});
  const [loading, setLoading] = useState(true);

  // Group dialog state
  const [groupDialog, setGroupDialog] = useState<{ open: boolean; editing: Group | null }>({ open: false, editing: null });
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);

  // Review dialog state
  const [reviewDialog, setReviewDialog] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [rvTitle, setRvTitle] = useState("");
  const [rvDesc, setRvDesc] = useState("");
  const [rvUrl, setRvUrl] = useState("");
  const [rvFreq, setRvFreq] = useState<Review["frequency"]>("monthly");
  const [rvType, setRvType] = useState<Review["review_type"]>("self");
  const [rvGroup, setRvGroup] = useState<string>("");
  const [rvStart, setRvStart] = useState("");
  const [rvEnd, setRvEnd] = useState("");

  // Progress drilldown
  const [drillReview, setDrillReview] = useState<Review | null>(null);
  const [drillRows, setDrillRows] = useState<{ id: string; assignee: string; subject: string | null; is_completed: boolean; completed_at: string | null }[]>([]);

  const loadAll = async () => {
    setLoading(true);
    const [profRes, grpRes, memRes, rvRes] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, is_active").order("full_name"),
      supabase.from("feedback_groups").select("*").order("created_at", { ascending: false }),
      supabase.from("feedback_group_members").select("*"),
      supabase.from("feedback_reviews").select("*").order("start_date", { ascending: false }),
    ]);
    const loadedProfiles = (profRes.data as Profile[]) || [];
    setProfiles(loadedProfiles);
    setGroups((grpRes.data as Group[]) || []);
    setMembers((memRes.data as Member[]) || []);
    setReviews((rvRes.data as Review[]) || []);

    // Progress — hide inactive members from counts
    const activeIds = new Set(loadedProfiles.filter((p) => p.is_active).map((p) => p.id));
    const { data: assigns } = await supabase
      .from("feedback_assignments")
      .select("review_id, is_completed, assignee_id, subject_id");
    const map: Record<string, { total: number; done: number }> = {};
    (assigns || []).forEach((a: any) => {
      if (!activeIds.has(a.assignee_id) || (a.subject_id && !activeIds.has(a.subject_id))) return;
      if (!map[a.review_id]) map[a.review_id] = { total: 0, done: 0 };
      map[a.review_id].total += 1;
      if (a.is_completed) map[a.review_id].done += 1;
    });
    setProgress(map);
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const profileMap = useMemo(() => {
    const m: Record<string, Profile> = {};
    profiles.forEach((p) => { m[p.id] = p; });
    return m;
  }, [profiles]);

  const groupMap = useMemo(() => {
    const m: Record<string, Group> = {};
    groups.forEach((g) => { m[g.id] = g; });
    return m;
  }, [groups]);

  const membersByGroup = useMemo(() => {
    const m: Record<string, string[]> = {};
    members.forEach((mm) => {
      if (!m[mm.group_id]) m[mm.group_id] = [];
      m[mm.group_id].push(mm.user_id);
    });
    return m;
  }, [members]);

  // --- Group save ---
  const openNewGroup = () => {
    setGroupName(""); setGroupDesc(""); setGroupMemberIds([]);
    setGroupDialog({ open: true, editing: null });
  };
  const openEditGroup = (g: Group) => {
    setGroupName(g.name); setGroupDesc(g.description || "");
    setGroupMemberIds(membersByGroup[g.id] || []);
    setGroupDialog({ open: true, editing: g });
  };

  const saveGroup = async () => {
    if (!groupName.trim()) { toast.error("Group name is required"); return; }
    let groupId = groupDialog.editing?.id;
    if (groupDialog.editing) {
      const { error } = await supabase.from("feedback_groups")
        .update({ name: groupName.trim(), description: groupDesc.trim() || null })
        .eq("id", groupDialog.editing.id);
      if (error) { toast.error(error.message); return; }
    } else {
      const { data, error } = await supabase.from("feedback_groups")
        .insert({ name: groupName.trim(), description: groupDesc.trim() || null, created_by: user?.id })
        .select().single();
      if (error) { toast.error(error.message); return; }
      groupId = data.id;
    }
    if (!groupId) return;

    // Sync members: delete removed, insert new
    const existing = new Set(membersByGroup[groupId] || []);
    const desired = new Set(groupMemberIds);
    const toAdd = [...desired].filter((id) => !existing.has(id));
    const toRemove = [...existing].filter((id) => !desired.has(id));
    if (toRemove.length) {
      await supabase.from("feedback_group_members").delete().eq("group_id", groupId).in("user_id", toRemove);
    }
    if (toAdd.length) {
      await supabase.from("feedback_group_members").insert(toAdd.map((uid) => ({ group_id: groupId!, user_id: uid })));
    }
    toast.success("Group saved");
    setGroupDialog({ open: false, editing: null });
    loadAll();
  };

  const deleteGroup = async (g: Group) => {
    if (!confirm(`Delete group "${g.name}"? This will remove related reviews and assignments.`)) return;
    const { error } = await supabase.from("feedback_groups").delete().eq("id", g.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Group deleted");
    loadAll();
  };

  // --- Review save ---
  const openNewReview = () => {
    setEditingReview(null);
    setRvTitle(""); setRvDesc(""); setRvUrl(""); setRvFreq("monthly"); setRvType("self");
    setRvGroup(groups[0]?.id || "");
    const now = new Date();
    setRvStart(now.toISOString().slice(0, 10));
    const end = new Date(now); end.setDate(end.getDate() + 14);
    setRvEnd(end.toISOString().slice(0, 10));
    setReviewDialog(true);
  };
  const openEditReview = (r: Review) => {
    setEditingReview(r);
    setRvTitle(r.title); setRvDesc(r.description || ""); setRvUrl(r.form_url);
    setRvFreq(r.frequency); setRvType(r.review_type); setRvGroup(r.group_id);
    setRvStart(r.start_date); setRvEnd(r.end_date);
    setReviewDialog(true);
  };

  const saveReview = async () => {
    if (!rvTitle.trim() || !rvUrl.trim() || !rvGroup || !rvStart || !rvEnd) {
      toast.error("Fill in title, form URL, group, and dates"); return;
    }
    if (rvEnd < rvStart) { toast.error("End date must be after start"); return; }

    const payload = {
      title: rvTitle.trim(),
      description: rvDesc.trim() || null,
      form_url: rvUrl.trim(),
      frequency: rvFreq,
      review_type: rvType,
      group_id: rvGroup,
      start_date: rvStart,
      end_date: rvEnd,
    };

    let reviewId = editingReview?.id;
    if (editingReview) {
      const { error } = await supabase.from("feedback_reviews").update(payload).eq("id", editingReview.id);
      if (error) { toast.error(error.message); return; }
      // Wipe & regenerate assignments to match new group/type
      await supabase.from("feedback_assignments").delete().eq("review_id", editingReview.id);
    } else {
      const { data, error } = await supabase.from("feedback_reviews")
        .insert({ ...payload, created_by: user?.id }).select().single();
      if (error) { toast.error(error.message); return; }
      reviewId = data.id;
    }
    if (!reviewId) return;

    // Generate assignments for active members only
    const memberIds = (membersByGroup[rvGroup] || []).filter((id) => profileMap[id]?.is_active);
    const rows: { review_id: string; assignee_id: string; subject_id: string | null }[] = [];
    if (rvType === "self") {
      memberIds.forEach((uid) => rows.push({ review_id: reviewId!, assignee_id: uid, subject_id: uid }));
    } else {
      memberIds.forEach((a) => memberIds.forEach((b) => {
        if (a !== b) rows.push({ review_id: reviewId!, assignee_id: a, subject_id: b });
      }));
    }
    if (rows.length) {
      const { error } = await supabase.from("feedback_assignments").insert(rows);
      if (error) { toast.error(error.message); return; }
      toast.success(`Review saved · ${rows.length} assignment${rows.length === 1 ? "" : "s"} created`);
    } else {
      toast.warning(
        rvType === "peer" && memberIds.length < 2
          ? "Review saved, but peer reviews need at least 2 members in the group. No assignments created."
          : "Review saved, but the group has no members. No assignments created."
      );
    }
    setReviewDialog(false);
    loadAll();
  };

  const deleteReview = async (r: Review) => {
    if (!confirm(`Delete review "${r.title}"?`)) return;
    const { error } = await supabase.from("feedback_reviews").delete().eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Review deleted");
    loadAll();
  };

  // --- Progress drilldown ---
  const openDrill = async (r: Review) => {
    setDrillReview(r);
    const { data } = await supabase
      .from("feedback_assignments")
      .select("id, assignee_id, subject_id, is_completed, completed_at")
      .eq("review_id", r.id);
    const rows = (data || [])
      .filter((a: any) => {
        const assignee = profileMap[a.assignee_id];
        const subject = a.subject_id ? profileMap[a.subject_id] : null;
        return assignee?.is_active && (!a.subject_id || subject?.is_active);
      })
      .map((a: any) => ({
        id: a.id,
        assignee: profileMap[a.assignee_id]?.full_name || "Unknown",
        subject: a.subject_id ? (profileMap[a.subject_id]?.full_name || null) : null,
        is_completed: a.is_completed,
        completed_at: a.completed_at,
      }));
    rows.sort((a, b) => a.assignee.localeCompare(b.assignee));
    setDrillRows(rows);
  };

  const toggleMember = (id: string) => {
    setGroupMemberIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center">
          <ClipboardList className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Performance Reviews</h1>
          <p className="text-sm text-muted-foreground">Create groups, run review cycles with Google Forms, and track completion.</p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="groups"><Users2 className="h-4 w-4 mr-1.5" />Groups</TabsTrigger>
          <TabsTrigger value="reviews"><ClipboardList className="h-4 w-4 mr-1.5" />Reviews</TabsTrigger>
          <TabsTrigger value="progress"><BarChart3 className="h-4 w-4 mr-1.5" />Progress</TabsTrigger>
        </TabsList>

        {/* GROUPS */}
        <TabsContent value="groups" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={openNewGroup}><Plus className="h-4 w-4 mr-1" />New group</Button>
          </div>
          {groups.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No groups yet. Create one to assign reviews to.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {groups.map((g) => {
                const ids = membersByGroup[g.id] || [];
                return (
                  <div key={g.id} className="rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground">{g.name}</h3>
                        {g.description && <p className="text-xs text-muted-foreground mt-0.5">{g.description}</p>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button size="icon" variant="ghost" onClick={() => openEditGroup(g)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteGroup(g)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3 mb-2">{ids.length} member{ids.length === 1 ? "" : "s"}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ids.slice(0, 8).map((uid) => (
                        <span key={uid} className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                          {profileMap[uid]?.full_name || "—"}
                        </span>
                      ))}
                      {ids.length > 8 && <span className="text-[11px] text-muted-foreground">+{ids.length - 8} more</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* REVIEWS */}
        <TabsContent value="reviews" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={openNewReview} disabled={groups.length === 0}>
              <Plus className="h-4 w-4 mr-1" />New review
            </Button>
          </div>
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No reviews yet.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => {
                const p = progress[r.id] || { total: 0, done: 0 };
                const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
                return (
                  <div key={r.id} className="rounded-2xl border border-border bg-card p-4 md:p-5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-foreground">{r.title}</h3>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
                            {freqLabel[r.frequency]}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border bg-background/60 text-muted-foreground capitalize">
                            {r.review_type}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border bg-background/60 text-muted-foreground">
                            {groupMap[r.group_id]?.name || "—"}
                          </span>
                        </div>
                        {r.description && <p className="text-xs text-muted-foreground mt-1.5">{r.description}</p>}
                        <p className="text-xs text-muted-foreground mt-2">
                          {format(new Date(r.start_date), "MMM dd")} – {format(new Date(r.end_date), "MMM dd, yyyy")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a href={r.form_url} target="_blank" rel="noopener noreferrer"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-muted text-muted-foreground">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <Button size="icon" variant="ghost" onClick={() => openEditReview(r)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteReview(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Progress value={pct} className="h-2 flex-1" />
                      <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">{p.done}/{p.total} · {pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* PROGRESS */}
        <TabsContent value="progress" className="space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No reviews to track.
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="grid grid-cols-12 gap-2 px-4 py-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold border-b border-border">
                <div className="col-span-5">Review</div>
                <div className="col-span-2">Group</div>
                <div className="col-span-2">Window</div>
                <div className="col-span-3">Completion</div>
              </div>
              {reviews.map((r) => {
                const p = progress[r.id] || { total: 0, done: 0 };
                const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
                return (
                  <button key={r.id} onClick={() => openDrill(r)}
                    className="w-full grid grid-cols-12 gap-2 px-4 py-3 items-center hover:bg-muted/50 text-left border-b border-border last:border-b-0">
                    <div className="col-span-5 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{r.title}</p>
                      <p className="text-[11px] text-muted-foreground">{freqLabel[r.frequency]} · {r.review_type}</p>
                    </div>
                    <div className="col-span-2 text-xs text-muted-foreground truncate">{groupMap[r.group_id]?.name || "—"}</div>
                    <div className="col-span-2 text-xs text-muted-foreground">{format(new Date(r.start_date), "MMM dd")} – {format(new Date(r.end_date), "MMM dd")}</div>
                    <div className="col-span-3 flex items-center gap-2">
                      <Progress value={pct} className="h-2 flex-1" />
                      <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">{p.done}/{p.total}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Group dialog */}
      <Dialog open={groupDialog.open} onOpenChange={(o) => setGroupDialog({ open: o, editing: o ? groupDialog.editing : null })}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{groupDialog.editing ? "Edit group" : "New group"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Engineering" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label>Members ({groupMemberIds.length})</Label>
              <div className="max-h-64 overflow-y-auto rounded-lg border border-border p-2 space-y-1">
                {profiles.filter((p) => p.is_active).map((p) => (
                  <label key={p.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted cursor-pointer text-sm">
                    <input type="checkbox" checked={groupMemberIds.includes(p.id)} onChange={() => toggleMember(p.id)} />
                    <span className="truncate">{p.full_name || p.email}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setGroupDialog({ open: false, editing: null })}>Cancel</Button>
            <Button onClick={saveGroup}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review dialog */}
      <Dialog open={reviewDialog} onOpenChange={setReviewDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingReview ? "Edit review" : "New review"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={rvTitle} onChange={(e) => setRvTitle(e.target.value)} placeholder="Q1 2026 Self-Review" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={rvDesc} onChange={(e) => setRvDesc(e.target.value)} placeholder="Optional context for the team" />
            </div>
            <div className="space-y-1.5">
              <Label>Google Form URL</Label>
              <Input value={rvUrl} onChange={(e) => setRvUrl(e.target.value)} placeholder="https://docs.google.com/forms/..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Frequency</Label>
                <Select value={rvFreq} onValueChange={(v) => setRvFreq(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="half_yearly">Half-Yearly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={rvType} onValueChange={(v) => setRvType(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="self">Self review</SelectItem>
                    <SelectItem value="peer">Peer review</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Group</Label>
              <Select value={rvGroup} onValueChange={setRvGroup}>
                <SelectTrigger><SelectValue placeholder="Pick a group" /></SelectTrigger>
                <SelectContent>
                  {groups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Window start</Label>
                <Input type="date" value={rvStart} onChange={(e) => setRvStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Window end</Label>
                <Input type="date" value={rvEnd} onChange={(e) => setRvEnd(e.target.value)} />
              </div>
            </div>
            {editingReview && (
              <p className="text-[11px] text-warning">Editing regenerates assignments — completion data for this review will reset.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewDialog(false)}>Cancel</Button>
            <Button onClick={saveReview}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Drilldown dialog */}
      <Dialog open={!!drillReview} onOpenChange={(o) => !o && setDrillReview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{drillReview?.title}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {drillRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No assignments yet — add members to the group.</p>
            ) : (
              <div className="divide-y divide-border">
                {drillRows.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-foreground truncate">{r.assignee}</p>
                      {r.subject && r.subject !== r.assignee && (
                        <p className="text-[11px] text-muted-foreground">Reviewing: {r.subject}</p>
                      )}
                    </div>
                    <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-full",
                      r.is_completed ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                    )}>
                      {r.is_completed
                        ? `Done${r.completed_at ? ` · ${format(new Date(r.completed_at), "MMM dd")}` : ""}`
                        : "Pending"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
