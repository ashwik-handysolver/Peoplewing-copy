import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ClipboardList, Plus, Trash2, ArrowLeft, Send, Target, Star, Users, Copy, UserRound, FolderOpen } from "lucide-react";
import { format } from "date-fns";
import { calcOverall, calcKraScore, periodLabels, scoreBand, type KraLite } from "@/lib/reportCard";
import { cn } from "@/lib/utils";

type Cycle = { id: string; name: string; period_type: string; start_date: string; end_date: string; group_id: string; status: string; published_at: string | null; };
type Kra = { id: string; cycle_id: string; title: string; description: string | null; weight: number; sort_order: number; };
type Kpi = { id: string; kra_id: string; title: string; description: string | null; weight: number; sort_order: number; };
type Rating = { id?: string; cycle_id: string; user_id: string; kpi_id: string; score: number; feedback?: string | null; };
type Group = { id: string; name: string };
type Profile = { id: string; full_name: string; avatar_url: string | null };

export default function ReportCardManagement() {
  const { user } = useAuth();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupMembers, setGroupMembers] = useState<{ group_id: string; user_id: string }[]>([]);
  const [ratedMembers, setRatedMembers] = useState<{ cycle_id: string; user_id: string }[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Cycle | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [duplicateFrom, setDuplicateFrom] = useState<Cycle | null>(null);
  const [mode, setMode] = useState<"members" | "cycles">("members");
  const [openMember, setOpenMember] = useState<Profile | null>(null);

  const loadAll = async () => {
    setLoading(true);
    const [{ data: c }, { data: g }, { data: gm }, { data: rm }] = await Promise.all([
      supabase.from("kpi_cycles").select("*").order("created_at", { ascending: false }),
      supabase.from("feedback_groups").select("id, name").order("name"),
      supabase.from("feedback_group_members").select("group_id, user_id"),
      supabase.from("kpi_ratings").select("cycle_id, user_id"),
    ]);
    setCycles((c as any) || []);
    setGroups((g as any) || []);
    setGroupMembers((gm as any) || []);
    const uniqueRatedMembers = Array.from(
      new Map(((rm as any[]) || []).map((row) => [`${row.cycle_id}:${row.user_id}`, row])).values(),
    ) as { cycle_id: string; user_id: string }[];
    setRatedMembers(uniqueRatedMembers);
    const uids = Array.from(new Set([
      ...((gm as any[]) || []).map((x) => x.user_id),
      ...uniqueRatedMembers.map((x) => x.user_id),
    ]));
    if (uids.length) {
      const { data: p } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", uids as string[])
        .eq("is_active", true)
        .order("full_name");
      setPeople((p as any) || []);
    } else {
      setPeople([]);
    }
    setLoading(false);
  };
  useEffect(() => { loadAll(); }, []);

  // user_id -> group ids
  const memberGroupIds = useMemo(() => {
    const m = new Map<string, Set<string>>();
    groupMembers.forEach(r => {
      if (!m.has(r.user_id)) m.set(r.user_id, new Set());
      m.get(r.user_id)!.add(r.group_id);
    });
    return m;
  }, [groupMembers]);

  const cyclesForMember = (userId: string) => {
    const gids = memberGroupIds.get(userId) || new Set<string>();
    const ratedCycleIds = new Set(ratedMembers.filter(r => r.user_id === userId).map(r => r.cycle_id));
    return cycles.filter(c =>
      ratedCycleIds.has(c.id) || (c.status !== "published" && gids.has(c.group_id))
    );
  };

  if (selected) {
    return (
      <CycleDetail
        cycle={selected}
        onBack={() => { setSelected(null); loadAll(); }}
        groups={groups}
        focusUserId={openMember?.id}
      />
    );
  }

  const renderCycleCards = (list: Cycle[]) => (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {list.map(c => {
        const g = groups.find(g => g.id === c.group_id);
        return (
          <div key={c.id} className="relative group">
            <button onClick={() => setSelected(c)} className="text-left w-full">
              <Card className="hover:border-primary/50 transition-all hover:-translate-y-0.5 h-full">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-lg leading-tight">{c.name}</CardTitle>
                    <Badge variant={c.status === "published" ? "default" : "secondary"} className={c.status === "published" ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : ""}>
                      {c.status === "published" ? "Published" : "Draft"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 text-sm">
                  <div className="text-muted-foreground flex items-center gap-1.5"><Target className="h-3.5 w-3.5" />{periodLabels[c.period_type]}</div>
                  <div className="text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{g?.name || "—"}</div>
                  <div className="text-xs text-muted-foreground">{format(new Date(c.start_date), "MMM d, yyyy")} → {format(new Date(c.end_date), "MMM d, yyyy")}</div>
                </CardContent>
              </Card>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setDuplicateFrom(c); }}
              className="absolute bottom-3 right-3 h-8 px-2.5 rounded-md bg-background/80 backdrop-blur border border-border/60 text-xs flex items-center gap-1 opacity-0 group-hover:opacity-100 hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
              title="Duplicate this cycle (copies KRAs & KPIs)"
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-bold flex items-center gap-2">
            <ClipboardList className="h-7 w-7 text-primary" /> Report Card / KPI
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Create review cycles, define KRAs &amp; KPIs, rate your team and publish.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border/60 p-1 bg-muted/30">
            <button
              onClick={() => { setMode("members"); }}
              className={cn("px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5 transition-colors", mode === "members" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}
            >
              <UserRound className="h-3.5 w-3.5" /> By member
            </button>
            <button
              onClick={() => { setMode("cycles"); setOpenMember(null); }}
              className={cn("px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5 transition-colors", mode === "cycles" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground")}
            >
              <Target className="h-3.5 w-3.5" /> By cycle
            </button>
          </div>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New Cycle</Button></DialogTrigger>
            <CreateCycleDialog groups={groups} userId={user?.id} onCreated={() => { setCreateOpen(false); loadAll(); }} />
          </Dialog>
        </div>
      </div>

      {loading ? (
        <div className="h-40 grid place-items-center"><div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>
      ) : mode === "cycles" ? (
        cycles.length === 0
          ? <Card><CardContent className="py-12 text-center text-muted-foreground">No cycles yet. Create one to get started.</CardContent></Card>
          : renderCycleCards(cycles)
      ) : openMember ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => setOpenMember(null)}><ArrowLeft className="h-4 w-4 mr-1" />All members</Button>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-full overflow-hidden bg-muted">
                {openMember.avatar_url
                  ? <img src={openMember.avatar_url} alt="" className="h-full w-full object-cover" />
                  : <div className="h-full w-full grid place-items-center text-sm font-semibold">{openMember.full_name?.[0]}</div>}
              </div>
              <div>
                <div className="font-semibold leading-tight">{openMember.full_name}</div>
                <div className="text-xs text-muted-foreground">{cyclesForMember(openMember.id).length} cycle(s)</div>
              </div>
            </div>
          </div>
          {cyclesForMember(openMember.id).length === 0
            ? <Card><CardContent className="py-12 text-center text-muted-foreground">No cycles for this member yet.</CardContent></Card>
            : renderCycleCards(cyclesForMember(openMember.id))}
        </div>
      ) : people.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">No members in any review group yet.</CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {people.map(p => {
            const list = cyclesForMember(p.id);
            const published = list.filter(c => c.status === "published").length;
            return (
              <button key={p.id} onClick={() => setOpenMember(p)} className="text-left">
                <Card className="hover:border-primary/50 transition-all hover:-translate-y-0.5 h-full">
                  <CardContent className="p-4 flex items-center gap-3">
                    <div className="relative">
                      <div className="h-11 w-11 rounded-full overflow-hidden bg-muted">
                        {p.avatar_url
                          ? <img src={p.avatar_url} alt="" className="h-full w-full object-cover" />
                          : <div className="h-full w-full grid place-items-center text-sm font-semibold">{p.full_name?.[0]}</div>}
                      </div>
                      <FolderOpen className="h-4 w-4 text-primary absolute -bottom-1 -right-1 bg-background rounded-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{p.full_name}</div>
                      <div className="text-xs text-muted-foreground">{list.length} cycle{list.length === 1 ? "" : "s"} · {published} published</div>
                    </div>
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </div>
      )}

      <Dialog open={!!duplicateFrom} onOpenChange={(o) => !o && setDuplicateFrom(null)}>
        {duplicateFrom && (
          <DuplicateCycleDialog
            source={duplicateFrom}
            groups={groups}
            userId={user?.id}
            onDone={() => { setDuplicateFrom(null); loadAll(); }}
          />
        )}
      </Dialog>
    </div>
  );
}


/* ---------------- Duplicate cycle dialog ---------------- */
function DuplicateCycleDialog({ source, groups, userId, onDone }: { source: Cycle; groups: Group[]; userId?: string; onDone: () => void }) {
  // Suggest next period based on source dates
  const suggestNext = () => {
    const s = new Date(source.start_date);
    const e = new Date(source.end_date);
    const diffMs = e.getTime() - s.getTime();
    const nextStart = new Date(e.getTime() + 24 * 60 * 60 * 1000);
    const nextEnd = new Date(nextStart.getTime() + diffMs);
    return { start: nextStart.toISOString().slice(0, 10), end: nextEnd.toISOString().slice(0, 10) };
  };
  const suggested = suggestNext();
  const [name, setName] = useState(source.name + " (Copy)");
  const [start, setStart] = useState(suggested.start);
  const [end, setEnd] = useState(suggested.end);
  const [groupId, setGroupId] = useState(source.group_id);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name || !start || !end || !groupId) { toast.error("Fill all fields"); return; }
    setSaving(true);
    try {
      // 1. Create new cycle
      const { data: newCycle, error: cErr } = await supabase.from("kpi_cycles").insert({
        name, period_type: source.period_type, start_date: start, end_date: end,
        group_id: groupId, created_by: userId, status: "draft",
      } as any).select().single();
      if (cErr || !newCycle) throw cErr || new Error("Failed to create cycle");

      // 2. Load source KRAs
      const { data: srcKras } = await supabase.from("kras").select("*").eq("cycle_id", source.id).order("sort_order");
      if (srcKras && srcKras.length) {
        const kraPayload = srcKras.map((k: any) => ({
          cycle_id: (newCycle as any).id, title: k.title, description: k.description,
          weight: k.weight, sort_order: k.sort_order,
        }));
        const { data: newKras, error: kErr } = await supabase.from("kras").insert(kraPayload as any).select();
        if (kErr) throw kErr;

        // Map old KRA id -> new KRA id (by matching title + sort_order order)
        const idMap = new Map<string, string>();
        srcKras.forEach((old: any, i: number) => {
          const match = (newKras as any[])?.find(n => n.title === old.title && n.sort_order === old.sort_order);
          if (match) idMap.set(old.id, match.id);
        });

        // 3. Load & copy KPIs
        const oldKraIds = srcKras.map((k: any) => k.id);
        const { data: srcKpis } = await supabase.from("kpis").select("*").in("kra_id", oldKraIds).order("sort_order");
        if (srcKpis && srcKpis.length) {
          const kpiPayload = srcKpis
            .filter((kp: any) => idMap.has(kp.kra_id))
            .map((kp: any) => ({
              kra_id: idMap.get(kp.kra_id)!, title: kp.title, description: kp.description,
              weight: kp.weight, sort_order: kp.sort_order,
            }));
          if (kpiPayload.length) {
            const { error: kpiErr } = await supabase.from("kpis").insert(kpiPayload as any);
            if (kpiErr) throw kpiErr;
          }
        }
      }
      toast.success("Cycle duplicated — KRAs & KPIs copied. Ratings start fresh.");
      onDone();
    } catch (err: any) {
      toast.error(err?.message || "Failed to duplicate");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle>Duplicate Cycle</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground -mt-1">Copies KRAs, KPIs & weights from <span className="text-foreground font-medium">{source.name}</span>. Ratings and publish status start fresh.</p>
      <div className="space-y-3">
        <div><Label>New cycle name</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
        <div>
          <Label>Group</Label>
          <Select value={groupId} onValueChange={setGroupId}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{groups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Start date</Label><Input type="date" value={start} onChange={e => setStart(e.target.value)} /></div>
          <div><Label>End date</Label><Input type="date" value={end} onChange={e => setEnd(e.target.value)} /></div>
        </div>
      </div>
      <DialogFooter><Button onClick={submit} disabled={saving}>{saving ? "Duplicating..." : "Duplicate"}</Button></DialogFooter>
    </DialogContent>
  );
}

/* ---------------- Create cycle dialog ---------------- */
function CreateCycleDialog({ groups, userId, onCreated }: { groups: Group[]; userId?: string; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [period, setPeriod] = useState("quarterly");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [groupId, setGroupId] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name || !start || !end || !groupId) { toast.error("Fill all fields"); return; }
    setSaving(true);
    const { error } = await supabase.from("kpi_cycles").insert({
      name, period_type: period, start_date: start, end_date: end, group_id: groupId, created_by: userId
    } as any);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Cycle created");
    onCreated();
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle>New Review Cycle</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div><Label>Cycle name</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Q1 2026 Performance" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Frequency</Label>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="quarterly">Quarterly</SelectItem>
                <SelectItem value="half_yearly">Half-Yearly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Group</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger><SelectValue placeholder="Select group" /></SelectTrigger>
              <SelectContent>{groups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Start date</Label><Input type="date" value={start} onChange={e => setStart(e.target.value)} /></div>
          <div><Label>End date</Label><Input type="date" value={end} onChange={e => setEnd(e.target.value)} /></div>
        </div>
      </div>
      <DialogFooter><Button onClick={submit} disabled={saving}>{saving ? "Creating..." : "Create"}</Button></DialogFooter>
    </DialogContent>
  );
}

/* ---------------- Cycle detail (KRAs + KPIs + Ratings) ---------------- */
function CycleDetail({ cycle, onBack, groups, focusUserId }: { cycle: Cycle; onBack: () => void; groups: Group[]; focusUserId?: string }) {
  const { user } = useAuth();
  const [kras, setKras] = useState<Kra[]>([]);
  const [kpis, setKpis] = useState<Kpi[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [loading, setLoading] = useState(true);
  // Per-member publish: a user_id in this set can see their report card.
  const [publishedUsers, setPublishedUsers] = useState<Set<string>>(new Set());

  const groupName = groups.find(g => g.id === cycle.group_id)?.name || "—";

  const load = async () => {
    setLoading(true);
    const [{ data: kraData }, { data: gm }, { data: rd }, { data: pr }] = await Promise.all([
      supabase.from("kras").select("*").eq("cycle_id", cycle.id).order("sort_order"),
      supabase.from("feedback_group_members").select("user_id").eq("group_id", cycle.group_id),
      supabase.from("kpi_ratings").select("*").eq("cycle_id", cycle.id),
      (supabase as any).from("kpi_published_reports").select("user_id").eq("cycle_id", cycle.id),
    ]);
    setPublishedUsers(new Set(((pr as any[]) || []).map((r) => r.user_id)));
    const kraList = (kraData as any) || [];
    setKras(kraList);
    const kraIds = kraList.map((k: Kra) => k.id);
    const uids = Array.from(new Set([
      ...(gm || []).map((x: any) => x.user_id),
      ...((rd as any[]) || []).map((x) => x.user_id),
    ]));

    const [kpiRes, profilesRes] = await Promise.all([
      kraIds.length
        ? supabase.from("kpis").select("*").in("kra_id", kraIds).order("sort_order")
        : Promise.resolve({ data: [] as any[] }),
      uids.length
        ? supabase.from("profiles").select("id, full_name, avatar_url").in("id", uids).eq("is_active", true)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    let kpiList: Kpi[] = [];
    kpiList = (kpiRes.data as any) || [];
    setKpis(kpiList);
    setMembers((profilesRes.data as any) || []);
    setRatings((rd as any) || []);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [cycle.id]);

  const applySavedRatings = (savedRows: Rating[]) => {
    if (!savedRows.length) return;
    setRatings((prev) => {
      const savedKeys = new Set(savedRows.map((r) => `${r.user_id}:${r.kpi_id}`));
      return [
        ...prev.filter((r) => !savedKeys.has(`${r.user_id}:${r.kpi_id}`)),
        ...savedRows,
      ];
    });
  };

  const togglePublish = async (userId: string, publish: boolean) => {
    if (publish) {
      const { error } = await (supabase as any)
        .from("kpi_published_reports")
        .insert({ cycle_id: cycle.id, user_id: userId, published_by: user?.id });
      if (error) { toast.error(error.message); return; }
      setPublishedUsers((p) => new Set(p).add(userId));
      toast.success("Published — user notified");
    } else {
      const { error } = await (supabase as any)
        .from("kpi_published_reports")
        .delete()
        .eq("cycle_id", cycle.id)
        .eq("user_id", userId);
      if (error) { toast.error(error.message); return; }
      setPublishedUsers((p) => { const n = new Set(p); n.delete(userId); return n; });
      toast.success("Unpublished — hidden from user");
    }
  };

  const remove = async () => {
    if (!confirm("Delete this cycle and all data?")) return;
    const { error } = await supabase.from("kpi_cycles").delete().eq("id", cycle.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted"); onBack();
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" />Back</Button>
          <div>
            <h1 className="text-2xl font-display font-bold">{cycle.name}</h1>
            <p className="text-sm text-muted-foreground">{periodLabels[cycle.period_type]} · {groupName} · {format(new Date(cycle.start_date), "MMM d")} – {format(new Date(cycle.end_date), "MMM d, yyyy")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={publishedUsers.size > 0 ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" : "bg-amber-500/15 text-amber-400 border-amber-500/30"}>
            {publishedUsers.size} of {members.length} published
          </Badge>
          <Button variant="ghost" size="icon" onClick={remove}><Trash2 className="h-4 w-4 text-destructive" /></Button>
        </div>
      </div>

      <Tabs defaultValue={focusUserId ? "ratings" : "structure"}>
        <TabsList><TabsTrigger value="structure">KRAs &amp; KPIs</TabsTrigger><TabsTrigger value="ratings">Ratings</TabsTrigger></TabsList>
        <TabsContent value="structure" className="space-y-4 mt-4">
          <KraEditor cycleId={cycle.id} kras={kras} kpis={kpis} reload={load} />
        </TabsContent>
        <TabsContent value="ratings" className="space-y-4 mt-4">
          {loading ? <div className="h-32 grid place-items-center"><div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>
            : <RatingsEditor cycleId={cycle.id} kras={kras} kpis={kpis} members={members} ratings={ratings} onSaved={applySavedRatings} focusUserId={focusUserId} publishedUsers={publishedUsers} onTogglePublish={togglePublish} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------------- KRA editor ---------------- */
function KraEditor({ cycleId, kras, kpis, reload }: { cycleId: string; kras: Kra[]; kpis: Kpi[]; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [editKra, setEditKra] = useState<Kra | null>(null);
  const [title, setTitle] = useState(""); const [desc, setDesc] = useState(""); const [weight, setWeight] = useState("0");

  const totalKraW = kras.reduce((s, k) => s + (Number(k.weight) || 0), 0);

  const save = async () => {
    if (!title) { toast.error("Title required"); return; }
    const payload = { title, description: desc || null, weight: Number(weight) || 0, cycle_id: cycleId, sort_order: kras.length };
    const { error } = editKra
      ? await supabase.from("kras").update(payload as any).eq("id", editKra.id)
      : await supabase.from("kras").insert(payload as any);
    if (error) { toast.error(error.message); return; }
    setOpen(false); setTitle(""); setDesc(""); setWeight("0"); setEditKra(null);
    reload();
  };

  const startEdit = (k: Kra) => { setEditKra(k); setTitle(k.title); setDesc(k.description || ""); setWeight(String(k.weight)); setOpen(true); };
  const startNew = () => { setEditKra(null); setTitle(""); setDesc(""); setWeight("0"); setOpen(true); };

  const remove = async (id: string) => { if (!confirm("Delete KRA?")) return; await supabase.from("kras").delete().eq("id", id); reload(); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">Total KRA weight: <span className={cn("font-semibold", totalKraW === 100 ? "text-emerald-400" : "text-amber-400")}>{totalKraW}%</span> {totalKraW !== 100 && "(recommend 100%)"}</div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" onClick={startNew}><Plus className="h-4 w-4 mr-1" />Add KRA</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{editKra ? "Edit" : "Add"} KRA</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Customer Success" /></div>
              <div><Label>Description (optional)</Label><Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} /></div>
              <div><Label>Weight (%)</Label><Input type="number" value={weight} onChange={e => setWeight(e.target.value)} /></div>
            </div>
            <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {kras.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">Add your first KRA to start.</CardContent></Card>}

      {kras.map(kra => {
        const childs = kpis.filter(k => k.kra_id === kra.id);
        const childW = childs.reduce((s, k) => s + (Number(k.weight) || 0), 0);
        return (
          <Card key={kra.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-lg">{kra.title} <span className="text-sm font-normal text-muted-foreground ml-1">· {kra.weight}%</span></CardTitle>
                {kra.description && <p className="text-sm text-muted-foreground mt-1">{kra.description}</p>}
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => startEdit(kra)}>Edit</Button>
                <Button variant="ghost" size="icon" onClick={() => remove(kra.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <KpiList kraId={kra.id} kpis={childs} childW={childW} reload={reload} />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function KpiList({ kraId, kpis, childW, reload }: { kraId: string; kpis: Kpi[]; childW: number; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Kpi | null>(null);
  const [title, setTitle] = useState(""); const [desc, setDesc] = useState(""); const [weight, setWeight] = useState("0");

  const save = async () => {
    if (!title) { toast.error("Title required"); return; }
    const payload = { title, description: desc || null, weight: Number(weight) || 0, kra_id: kraId, sort_order: kpis.length };
    const { error } = edit
      ? await supabase.from("kpis").update(payload as any).eq("id", edit.id)
      : await supabase.from("kpis").insert(payload as any);
    if (error) { toast.error(error.message); return; }
    setOpen(false); setTitle(""); setDesc(""); setWeight("0"); setEdit(null); reload();
  };
  const startNew = () => { setEdit(null); setTitle(""); setDesc(""); setWeight("0"); setOpen(true); };
  const startEdit = (k: Kpi) => { setEdit(k); setTitle(k.title); setDesc(k.description || ""); setWeight(String(k.weight)); setOpen(true); };
  const remove = async (id: string) => { if (!confirm("Delete KPI?")) return; await supabase.from("kpis").delete().eq("id", id); reload(); };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">KPIs · weight {childW}%</p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button variant="outline" size="sm" onClick={startNew}><Plus className="h-3.5 w-3.5 mr-1" />KPI</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{edit ? "Edit" : "Add"} KPI</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} /></div>
              <div><Label>Description (optional)</Label><Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} /></div>
              <div><Label>Weight within KRA (%)</Label><Input type="number" value={weight} onChange={e => setWeight(e.target.value)} /></div>
            </div>
            <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {kpis.length === 0 && <p className="text-sm text-muted-foreground italic">No KPIs yet.</p>}
      {kpis.map(k => (
        <div key={k.id} className="flex items-center justify-between rounded-lg border border-border/60 p-2.5 bg-muted/30">
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{k.title} <span className="text-xs text-muted-foreground">· {k.weight}%</span></div>
            {k.description && <div className="text-xs text-muted-foreground truncate">{k.description}</div>}
          </div>
          <div className="flex gap-1 shrink-0">
            <Button variant="ghost" size="sm" onClick={() => startEdit(k)}>Edit</Button>
            <Button variant="ghost" size="icon" onClick={() => remove(k.id)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Ratings editor ---------------- */
function RatingsEditor({ cycleId, kras, kpis, members, ratings, onSaved, focusUserId, publishedUsers, onTogglePublish }: { cycleId: string; kras: Kra[]; kpis: Kpi[]; members: Profile[]; ratings: Rating[]; onSaved: (rows: Rating[]) => void; focusUserId?: string; publishedUsers: Set<string>; onTogglePublish: (userId: string, publish: boolean) => void }) {
  const { user } = useAuth();
  const [activeUser, setActiveUser] = useState<string>(focusUserId || members[0]?.id || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!activeUser && members[0]) setActiveUser(members[0].id); }, [members, activeUser]);

  const scoresMap = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    ratings.forEach(r => { (map[r.user_id] ||= {})[r.kpi_id] = Number(r.score); });
    return map;
  }, [ratings]);

  const savedKpiFb = useMemo(() => {
    const map: Record<string, Record<string, string>> = {};
    ratings.forEach(r => { (map[r.user_id] ||= {})[r.kpi_id] = (r as any).feedback || ""; });
    return map;
  }, [ratings]);

  const [local, setLocal] = useState<Record<string, string>>({});
  const [kpiFbLocal, setKpiFbLocal] = useState<Record<string, string>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [feedbackLocal, setFeedbackLocal] = useState<string | null>(null);

  // Persist in-progress edits so a tab switch / remount never loses typing.
  const draftKey = `kpi-draft:${cycleId}:${activeUser}`;
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => {
    setDraftReady(false);
    let scores: Record<string, string> = {};
    let fb: string | null = null;
    let kfb: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        scores = parsed?.local && typeof parsed.local === "object" ? parsed.local : {};
        fb = typeof parsed?.feedback === "string" ? parsed.feedback : null;
        kfb = parsed?.kpiFeedback && typeof parsed.kpiFeedback === "object" ? parsed.kpiFeedback : {};
      }
    } catch { /* ignore corrupt draft */ }
    setLocal(scores);
    setFeedbackLocal(fb);
    setKpiFbLocal(kfb);
    setDraftReady(true);
  }, [draftKey]);

  useEffect(() => {
    if (!draftReady || !activeUser) return;
    const hasDraft = Object.keys(local).length > 0 || Object.keys(kpiFbLocal).length > 0 || feedbackLocal !== null;
    try {
      if (hasDraft) localStorage.setItem(draftKey, JSON.stringify({ local, feedback: feedbackLocal, kpiFeedback: kpiFbLocal }));
      else localStorage.removeItem(draftKey);
    } catch { /* storage full / unavailable */ }
  }, [draftKey, draftReady, local, kpiFbLocal, feedbackLocal, activeUser]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("kpi_overall_feedback" as any).select("user_id, feedback").eq("cycle_id", cycleId);
      const map: Record<string, string> = {};
      (data || []).forEach((r: any) => { map[r.user_id] = r.feedback || ""; });
      setFeedbackMap(map);
    })();
  }, [cycleId]);


  const getVal = (kpiId: string): string => {
    if (local[kpiId] !== undefined) return local[kpiId];
    const v = scoresMap[activeUser]?.[kpiId];
    return v === undefined ? "" : String(v);
  };

  const currentFeedback = feedbackLocal !== null ? feedbackLocal : (feedbackMap[activeUser] || "");

  const kraLite: KraLite[] = kras.map(k => ({ id: k.id, weight: Number(k.weight) || 0, kpis: kpis.filter(p => p.kra_id === k.id).map(p => ({ id: p.id, weight: Number(p.weight) || 0 })) }));
  const userScores: Record<string, number | undefined> = {};
  kpis.forEach(k => {
    const v = local[k.id] !== undefined ? Number(local[k.id]) : scoresMap[activeUser]?.[k.id];
    if (typeof v === "number" && !isNaN(v)) userScores[k.id] = v;
  });
  const overall = calcOverall(kraLite, userScores);

  const getKpiFb = (kpiId: string): string =>
    kpiFbLocal[kpiId] !== undefined ? kpiFbLocal[kpiId] : (savedKpiFb[activeUser]?.[kpiId] || "");

  const save = async () => {
    if (saving) return;
    const touched = new Set([...Object.keys(local), ...Object.keys(kpiFbLocal)]);
    const rows = Array.from(touched)
      .map(kpi_id => {
        const raw = local[kpi_id] !== undefined ? local[kpi_id] : scoresMap[activeUser]?.[kpi_id];
        const num = raw === "" || raw === undefined || raw === null ? NaN : Number(raw);
        if (isNaN(num)) return null;
        return {
          cycle_id: cycleId,
          user_id: activeUser,
          kpi_id,
          score: Math.min(10, Math.max(0, num)),
          feedback: getKpiFb(kpi_id) || null,
          rated_by: user?.id,
        };
      })
      .filter(Boolean) as any[];

    const feedbackChanged = feedbackLocal !== null && feedbackLocal !== (feedbackMap[activeUser] || "");
    if (!rows.length && !feedbackChanged) { toast.info("Nothing to save"); return; }

    setSaving(true);
    try {
      if (rows.length) {
        const { error } = await supabase.from("kpi_ratings").upsert(rows as any, { onConflict: "cycle_id,user_id,kpi_id" });
        if (error) { toast.error(error.message); return; }
      }
      if (feedbackChanged) {
        const { error } = await supabase.from("kpi_overall_feedback" as any).upsert(
          { cycle_id: cycleId, user_id: activeUser, feedback: feedbackLocal || "", rated_by: user?.id } as any,
          { onConflict: "cycle_id,user_id" }
        );
        if (error) { toast.error(error.message); return; }
        setFeedbackMap(p => ({ ...p, [activeUser]: feedbackLocal || "" }));
      }
      toast.success("Saved");
      onSaved(rows as Rating[]);
      setLocal({});
      setKpiFbLocal({});
      setFeedbackLocal(null);
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }

    } finally {
      setSaving(false);
    }
  };

  if (!members.length) return <Card><CardContent className="py-10 text-center text-muted-foreground">No members in this group yet.</CardContent></Card>;
  if (!kpis.length) return <Card><CardContent className="py-10 text-center text-muted-foreground">Add KRAs and KPIs first.</CardContent></Card>;

  return (
    <div className="grid md:grid-cols-[240px_1fr] gap-4">
      <Card className="h-fit">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Members</CardTitle></CardHeader>
        <CardContent className="space-y-1 p-2">
          {members.map(m => {
            const has = Object.keys(scoresMap[m.id] || {}).length;
            return (
              <button key={m.id} onClick={() => setActiveUser(m.id)}
                className={cn("w-full text-left flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors", activeUser === m.id ? "bg-primary/10 text-primary" : "hover:bg-muted")}>
                <div className="h-7 w-7 rounded-full overflow-hidden bg-muted shrink-0">
                  {m.avatar_url ? <img src={m.avatar_url} className="h-full w-full object-cover" alt="" /> : <div className="h-full w-full grid place-items-center text-xs font-semibold">{m.full_name?.[0]}</div>}
                </div>
                <span className="truncate flex-1">{m.full_name}</span>
                {publishedUsers.has(m.id) && <span className="text-[10px] rounded-full bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5">Published</span>}
                {!publishedUsers.has(m.id) && has > 0 && <span className="text-[10px] rounded-full bg-muted text-muted-foreground px-1.5 py-0.5">{has}</span>}
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3 gap-2 flex-wrap">
          <CardTitle className="text-base">Rate {members.find(m => m.id === activeUser)?.full_name}</CardTitle>
          <div className="flex items-center gap-3">
            {overall !== null && (
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Live overall</div>
                <div className="text-2xl font-bold tabular-nums" style={{ color: scoreBand(overall).text }}>{overall.toFixed(2)}<span className="text-sm text-muted-foreground">/10</span></div>
              </div>
            )}
            {activeUser && (
              publishedUsers.has(activeUser) ? (
                <Button variant="outline" size="sm" onClick={() => onTogglePublish(activeUser, false)}>
                  <Send className="h-3.5 w-3.5 mr-1.5" />Unpublish
                </Button>
              ) : (
                <Button size="sm" onClick={() => onTogglePublish(activeUser, true)}>
                  <Send className="h-3.5 w-3.5 mr-1.5" />Publish
                </Button>
              )
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {kras.map(kra => {
            const childs = kpis.filter(k => k.kra_id === kra.id);
            const ks: Record<string, number | undefined> = {};
            childs.forEach(c => { const v = local[c.id] !== undefined ? Number(local[c.id]) : scoresMap[activeUser]?.[c.id]; if (typeof v === "number" && !isNaN(v)) ks[c.id] = v; });
            const kraScore = calcKraScore({ id: kra.id, weight: 0, kpis: childs.map(c => ({ id: c.id, weight: Number(c.weight) || 0 })) }, ks);
            return (
              <div key={kra.id} className="rounded-xl border border-border/60 p-3 bg-muted/20">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-semibold">{kra.title} <span className="text-xs text-muted-foreground">· {kra.weight}%</span></div>
                  {kraScore !== null && <div className="text-sm font-semibold tabular-nums">{(Math.trunc(kraScore * 100) / 100).toFixed(2)}<span className="text-xs text-muted-foreground">/10</span></div>}
                </div>
                <div className="space-y-2">
                  {childs.map(k => (
                    <div key={k.id} className="rounded-lg border border-border/50 bg-background/40 p-2.5 space-y-2">
                      <div className="grid grid-cols-[1fr_100px] gap-2 items-center">
                        <div className="min-w-0">
                          <div className="text-sm truncate">{k.title}</div>
                          <div className="text-xs text-muted-foreground">Weight {k.weight}%</div>
                        </div>
                        <Input type="number" min={0} max={10} step={0.5} placeholder="0–10"
                          value={getVal(k.id)} onChange={e => setLocal(p => ({ ...p, [k.id]: e.target.value }))} />
                      </div>
                      <Textarea rows={2} placeholder="Feedback for this KPI (optional)"
                        className="text-sm"
                        value={getKpiFb(k.id)}
                        onChange={e => setKpiFbLocal(p => ({ ...p, [k.id]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="rounded-xl border border-border/60 p-3 bg-muted/20">
            <Label className="text-sm font-semibold">Overall Feedback</Label>
            <p className="text-xs text-muted-foreground mb-2">A summary note shown alongside the score on the user's report card.</p>
            <Textarea
              rows={6}
              placeholder="Share strengths, areas to improve, and any context for this score..."
              value={currentFeedback}
              onChange={e => setFeedbackLocal(e.target.value)}
              className="min-h-[160px]"
            />
          </div>
          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}><Star className="h-4 w-4 mr-2" />{saving ? "Saving..." : "Save"}</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
