import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useRole } from "@/hooks/useRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Lightbulb, Rocket, Filter } from "lucide-react";
import { format } from "date-fns";

type Priority = "high" | "medium" | "low";
type Status = "pending" | "approved" | "live";

interface FeatureRequest {
  id: string;
  user_id: string;
  feature: string;
  description: string | null;
  priority: Priority;
  app_name: string;
  status: Status;
  created_at: string;
}

const PRIORITY_META: Record<Priority, { label: string; className: string }> = {
  high: { label: "High", className: "bg-red-500/15 text-red-400 border-red-500/30" },
  medium: { label: "Medium", className: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  low: { label: "Low", className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
};

const STATUS_META: Record<Status, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  approved: { label: "Approved", className: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  live: { label: "Live", className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
};

export default function FeatureRoadmap() {
  const { user } = useAuth();
  const { isHR } = useRole();
  const [items, setItems] = useState<FeatureRequest[]>([]);
  const [profiles, setProfiles] = useState<Record<string, { full_name: string; avatar_url: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FeatureRequest | null>(null);
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [priorityFilter, setPriorityFilter] = useState<Priority | "all">("all");

  const [form, setForm] = useState({
    feature: "",
    description: "",
    priority: "medium" as Priority,
    app_name: "",
    status: "pending" as Status,
  });

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("feature_requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const rows = (data || []) as FeatureRequest[];
    setItems(rows);
    const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
    if (userIds.length) {
      const { data: pf } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", userIds);
      const map: Record<string, { full_name: string; avatar_url: string | null }> = {};
      (pf || []).forEach((p: any) => {
        map[p.id] = { full_name: p.full_name, avatar_url: p.avatar_url };
      });
      setProfiles(map);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing(null);
    setForm({ feature: "", description: "", priority: "medium", app_name: "", status: "pending" });
    setDialogOpen(true);
  };

  const openEdit = (item: FeatureRequest) => {
    setEditing(item);
    setForm({
      feature: item.feature,
      description: item.description || "",
      priority: item.priority,
      app_name: item.app_name,
      status: item.status,
    });
    setDialogOpen(true);
  };

  const canEdit = (item: FeatureRequest) => isHR || item.user_id === user?.id;

  const save = async () => {
    if (!form.feature.trim() || !form.app_name.trim()) {
      toast({ title: "Feature and app name are required", variant: "destructive" });
      return;
    }
    if (!user) return;

    if (editing) {
      const payload: any = {
        feature: form.feature.trim(),
        description: form.description.trim() || null,
        priority: form.priority,
        app_name: form.app_name.trim(),
      };
      if (isHR) payload.status = form.status;
      const { error } = await supabase.from("feature_requests").update(payload).eq("id", editing.id);
      if (error) {
        toast({ title: "Update failed", description: error.message, variant: "destructive" });
        return;
      }
      toast({ title: "Feature request updated" });
    } else {
      const { error } = await supabase.from("feature_requests").insert({
        user_id: user.id,
        feature: form.feature.trim(),
        description: form.description.trim() || null,
        priority: form.priority,
        app_name: form.app_name.trim(),
        status: "pending",
      });
      if (error) {
        toast({ title: "Create failed", description: error.message, variant: "destructive" });
        return;
      }
      toast({ title: "Feature request submitted 🚀" });
    }
    setDialogOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this feature request?")) return;
    const { error } = await supabase.from("feature_requests").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Deleted" });
    load();
  };

  const quickStatus = async (item: FeatureRequest, status: Status) => {
    const { error } = await supabase.from("feature_requests").update({ status }).eq("id", item.id);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    load();
  };

  const filtered = useMemo(() => {
    return items.filter((i) =>
      (statusFilter === "all" || i.status === statusFilter) &&
      (priorityFilter === "all" || i.priority === priorityFilter)
    );
  }, [items, statusFilter, priorityFilter]);

  const counts = useMemo(() => ({
    total: items.length,
    pending: items.filter((i) => i.status === "pending").length,
    approved: items.filter((i) => i.status === "approved").length,
    live: items.filter((i) => i.status === "live").length,
  }), [items]);

  return (
    <div className="space-y-6 pb-16">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-gradient-to-br from-primary/10 via-background to-background p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary mb-2">
              <Rocket className="h-5 w-5" />
              <span className="text-xs font-medium tracking-wider uppercase">Feature Roadmap</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-heading font-semibold">Shape what we build next</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-xl">
              Share your ideas, vote with your priority, and follow every request as it moves from pending to live.
            </p>
          </div>
          <Button onClick={openNew} size="lg" className="gap-2">
            <Plus className="h-4 w-4" /> New Request
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total", value: counts.total, icon: Lightbulb },
          { label: "Pending", value: counts.pending, icon: Filter },
          { label: "Approved", value: counts.approved, icon: Rocket },
          { label: "Live", value: counts.live, icon: Rocket },
        ].map((s) => (
          <Card key={s.label} className="p-4 bg-card/50 backdrop-blur border-border/50">
            <div className="text-xs text-muted-foreground">{s.label}</div>
            <div className="text-2xl font-semibold mt-1">{s.value}</div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="live">Live</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={(v) => setPriorityFilter(v as any)}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Loading…</div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center bg-card/40 border-dashed border-border/50">
          <Lightbulb className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
          <div className="font-medium">No feature requests yet</div>
          <div className="text-sm text-muted-foreground mt-1">Be the first to suggest an idea.</div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const p = profiles[item.user_id];
            return (
              <Card key={item.id} className="p-5 bg-card/50 backdrop-blur border-border/50 hover:border-primary/40 transition-colors flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-heading font-semibold leading-snug break-words">{item.feature}</h3>
                  <Badge variant="outline" className={PRIORITY_META[item.priority].className}>
                    {PRIORITY_META[item.priority].label}
                  </Badge>
                </div>
                {item.description && (
                  <p className="text-sm text-muted-foreground break-words line-clamp-4">{item.description}</p>
                )}
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <Badge variant="secondary" className="font-normal">{item.app_name}</Badge>
                  <Badge variant="outline" className={STATUS_META[item.status].className}>
                    {STATUS_META[item.status].label}
                  </Badge>
                </div>
                <div className="mt-auto flex items-center justify-between pt-2 border-t border-border/40 text-xs text-muted-foreground">
                  <div className="truncate">
                    {p?.full_name || "Unknown"} · {format(new Date(item.created_at), "d MMM yyyy")}
                  </div>
                  <div className="flex items-center gap-1">
                    {isHR && item.status !== "live" && (
                      <Select value={item.status} onValueChange={(v) => quickStatus(item, v as Status)}>
                        <SelectTrigger className="h-7 w-[105px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="live">Live</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                    {canEdit(item) && (
                      <>
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(item)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:text-red-300" onClick={() => remove(item.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Feature Request" : "New Feature Request"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Feature</Label>
              <Input
                value={form.feature}
                onChange={(e) => setForm({ ...form, feature: e.target.value })}
                placeholder="What do you want to see built?"
                maxLength={200}
              />
            </div>
            <div>
              <Label>Short Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Add a bit of context (optional)"
                rows={3}
                maxLength={1000}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v as Priority })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>App Name</Label>
                <Input
                  value={form.app_name}
                  onChange={(e) => setForm({ ...form, app_name: e.target.value })}
                  placeholder="e.g. PeopleWing"
                  maxLength={100}
                />
              </div>
            </div>
            {isHR && editing && (
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as Status })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="live">Live</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save Changes" : "Submit"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
