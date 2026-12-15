import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Plus, Pencil, Trash2, Save, X, Search, History, CalendarDays, SlidersHorizontal, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cumulativeAllocation, countLeaveDays, clipLeaveToYear, offDayIndexSet, carryForwardDays, carryForwardReason, type LeaveTypeConfig } from "@/lib/leaveAllocation";
import { getHolidaysAll, getWorkTimeConfig } from "@/lib/orgDataCache";
import { format } from "date-fns";

interface Profile { id: string; full_name: string; email: string; joined_at: string | null; }
interface LeaveType extends LeaveTypeConfig { id: string; name: string; color: string; max_days: number; carry_forward?: boolean; }
interface Adjustment {
  id: string; user_id: string; leave_type_id: string; year: number; days: number; reason: string | null; created_at?: string;
}
interface LeaveRequest {
  id?: string; user_id: string; leave_type: string; start_date: string; end_date: string;
  is_half_day: boolean; status: string; half_day_period?: string | null; reason?: string | null; created_at?: string;
}

const currentYear = new Date().getFullYear();
const fmt = (d?: string | null) => (d ? format(new Date(d), "dd MMM yyyy") : "—");
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function LeaveBalances() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [allRequests, setAllRequests] = useState<LeaveRequest[]>([]);
  const [year, setYear] = useState(currentYear);
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Adjustment | null>(null);
  const [form, setForm] = useState({ leave_type_id: "", days: 0, reason: "" });
  const [auditUser, setAuditUser] = useState<Profile | null>(null);
  const [offDays, setOffDays] = useState<string[]>(["saturday", "sunday"]);
  const [holidaySet, setHolidaySet] = useState<Set<string>>(new Set());

  const offSet = useMemo(() => offDayIndexSet(offDays), [offDays]);
  // Weekends and holidays inside a leave range are never deducted.
  const daysUsed = (r: LeaveRequest) => { const c = clipLeaveToYear(r, year); return countLeaveDays(c.start_date, c.end_date, !!r.is_half_day, offSet, holidaySet); };

  useEffect(() => { loadAll(); }, [year]);

  const loadAll = async () => {
    getWorkTimeConfig<{ off_days: string[] }>("off_days").then((c) => { if (c?.off_days) setOffDays(c.off_days); });
    getHolidaysAll().then((h: any) => setHolidaySet(new Set((h || []).map((x: any) => String(x.date).slice(0, 10)))));
    const [p, t, a, r] = await Promise.all([
      (supabase as any).from("profiles").select("id, full_name, email, joined_at").eq("is_active", true).order("full_name"),
      (supabase as any).from("leave_types").select("id, name, color, max_days, is_paid, carry_forward, accrual_frequency, distribution, tenure_tiers").eq("is_active", true).order("name"),
      (supabase as any).from("leave_balance_adjustments").select("*").eq("year", year).order("created_at", { ascending: false }),
      (supabase as any).from("leave_requests")
        .select("id, user_id, leave_type, start_date, end_date, is_half_day, half_day_period, status, reason, created_at")
        .lte("start_date", `${year}-12-31`).gte("end_date", `${year}-01-01`)
        .order("start_date", { ascending: false }),
    ]);
    setProfiles((p.data || []) as Profile[]);
    setTypes(((t.data || []) as LeaveType[]).filter((type) => type.is_paid !== false));
    setAdjustments((a.data || []) as Adjustment[]);
    setAllRequests((r.data || []) as LeaveRequest[]);
  };

  const requests = useMemo(() => allRequests.filter(r => r.status === "approved"), [allRequests]);


  const filteredProfiles = useMemo(() => {
    const q = search.toLowerCase();
    return profiles.filter(p => !q || p.full_name?.toLowerCase().includes(q) || p.email?.toLowerCase().includes(q));
  }, [profiles, search]);

  const usedFor = (userId: string, typeName: string) => {
    const key = typeName.toLowerCase();
    return requests
      .filter(r => r.user_id === userId && (r.leave_type || "").toLowerCase() === key)
      .reduce((sum, r) => sum + daysUsed(r), 0);
  };

  const adjustedFor = (userId: string, typeId: string) =>
    adjustments.filter(a => a.user_id === userId && a.leave_type_id === typeId).reduce((s, a) => s + Number(a.days || 0), 0);

  const allocatedFor = (userId: string, t: LeaveType) => {
    const profile = profiles.find(p => p.id === userId);
    // If viewing a historical year, evaluate at that year's end; if current year, at today.
    const ref = year === currentYear ? new Date() : new Date(year, 11, 31);
    return cumulativeAllocation(t, profile?.joined_at ?? null, ref);
  };

  const balanceFor = (userId: string, t: LeaveType) =>
    allocatedFor(userId, t) + adjustedFor(userId, t.id) - usedFor(userId, t.name);

  const openCreate = (userId: string) => {
    setSelectedUserId(userId);
    setEditing(null);
    setForm({ leave_type_id: types[0]?.id || "", days: 0, reason: "" });
    setDialogOpen(true);
  };

  const openEdit = (adj: Adjustment) => {
    setSelectedUserId(adj.user_id);
    setEditing(adj);
    setForm({ leave_type_id: adj.leave_type_id, days: Number(adj.days), reason: adj.reason || "" });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!selectedUserId || !form.leave_type_id) return;
    const payload: any = {
      user_id: selectedUserId,
      leave_type_id: form.leave_type_id,
      year,
      days: form.days,
      reason: form.reason || null,
    };
    if (editing) {
      const { error } = await (supabase as any).from("leave_balance_adjustments").update(payload).eq("id", editing.id);
      if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
      toast({ title: "Updated", description: "Adjustment updated" });
    } else {
      payload.created_by = user?.id;
      const { error } = await (supabase as any).from("leave_balance_adjustments").insert(payload);
      if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
      toast({ title: "Saved", description: "Adjustment added" });
    }
    setDialogOpen(false);
    loadAll();
  };

  const handleDelete = async (id: string) => {
    const { error } = await (supabase as any).from("leave_balance_adjustments").delete().eq("id", id);
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
    toast({ title: "Deleted", description: "Adjustment removed" });
    loadAll();
  };

  // ---- Year-end carry forward rollover ----
  const [rollOpen, setRollOpen] = useState(false);
  const [rollCap, setRollCap] = useState<string>("");
  const [rollPosting, setRollPosting] = useState(false);
  const [alreadyRolled, setAlreadyRolled] = useState<Set<string>>(new Set());
  const cfTypes = useMemo(() => types.filter(t => t.carry_forward), [types]);

  const openRollover = async () => {
    setRollOpen(true);
    const { data, error } = await (supabase as any).from("leave_balance_adjustments")
      .select("user_id, leave_type_id").eq("year", year + 1).eq("reason", carryForwardReason(year));
    if (error) toast({ title: "Could not check earlier rollovers", description: error.message, variant: "destructive" });
    setAlreadyRolled(new Set((data || []).map((d: any) => `${d.user_id}:${d.leave_type_id}`)));
  };

  const rollRows = useMemo(() => {
    const cap = rollCap.trim() === "" ? null : Number(rollCap);
    const yearEnd = new Date(year, 11, 31);
    const rows: { profile: Profile; type: LeaveType; closing: number; carry: number; done: boolean }[] = [];
    for (const p of profiles) for (const t of cfTypes) {
      const closing = round2(cumulativeAllocation(t, p.joined_at, yearEnd) + adjustedFor(p.id, t.id) - usedFor(p.id, t.name));
      rows.push({ profile: p, type: t, closing, carry: carryForwardDays(closing, cap), done: alreadyRolled.has(`${p.id}:${t.id}`) });
    }
    return rows;
  }, [profiles, cfTypes, rollCap, year, adjustments, requests, alreadyRolled, offSet, holidaySet]);

  const toPost = rollRows.filter(r => !r.done && r.carry > 0);

  const postRollover = async () => {
    if (!toPost.length) return;
    setRollPosting(true);
    const { error } = await (supabase as any).from("leave_balance_adjustments").insert(toPost.map(r => ({
      user_id: r.profile.id, leave_type_id: r.type.id, year: year + 1, days: r.carry,
      reason: carryForwardReason(year), created_by: user?.id,
    })));
    setRollPosting(false);
    if (error) return toast({ title: "Error", description: error.message, variant: "destructive" });
    toast({ title: "Carry forward posted", description: `${toPost.length} balance(s) added to ${year + 1}` });
    setRollOpen(false);
  };

  const userAdjustments = (userId: string) => adjustments.filter(a => a.user_id === userId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Leave Balances</h1>
          <p className="text-sm text-muted-foreground">Manually adjust leave balances for any team member.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={openRollover}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Carry Forward to {year + 1}
          </Button>
          <Select value={String(year)} onValueChange={(v) => setYear(parseInt(v))}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[currentYear - 1, currentYear, currentYear + 1].map(y => (
                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Dialog open={rollOpen} onOpenChange={setRollOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Carry forward {year} to {year + 1}</DialogTitle></DialogHeader>
          {cfTypes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No leave type has Carry Forward turned on. Turn it on in Leave Types first.</p>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Unused days on 31 Dec {year} for: {cfTypes.map(t => t.name).join(", ")}. Review the list, then post.</p>
              <div className="flex items-center gap-2">
                <label className="text-sm text-foreground">Max days per employee</label>
                <input type="number" min={0} value={rollCap} onChange={(e) => setRollCap(e.target.value)} placeholder="No limit"
                  className="w-28 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div className="rounded-lg border border-border divide-y divide-border">
                <div className="grid grid-cols-4 gap-2 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <span>Employee</span><span>Leave type</span><span className="text-right">Unused</span><span className="text-right">Carry</span>
                </div>
                {rollRows.map(r => (
                  <div key={r.profile.id + r.type.id} className="grid grid-cols-4 gap-2 px-3 py-2 text-sm">
                    <span className="truncate text-foreground">{r.profile.full_name || r.profile.email}</span>
                    <span className="truncate text-muted-foreground">{r.type.name}</span>
                    <span className="text-right text-muted-foreground">{r.closing}</span>
                    <span className="text-right font-medium text-foreground">{r.done ? "Posted" : r.carry}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRollOpen(false)}>Cancel</Button>
                <Button onClick={postRollover} disabled={!toPost.length || rollPosting} className="gradient-primary text-primary-foreground">
                  {rollPosting ? "Posting..." : `Confirm and post to ${year + 1} (${toPost.length})`}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team members..."
          className="w-full rounded-lg border border-border bg-muted/30 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <div className="space-y-4">
        {filteredProfiles.map((p) => (
          <div key={p.id} className="liquid-glass rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <p className="font-semibold text-foreground">{p.full_name || p.email}</p>
                <p className="text-xs text-muted-foreground">{p.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setAuditUser(p)}>
                  <History className="h-3.5 w-3.5 mr-1.5" /> Audit
                </Button>
                <Button size="sm" onClick={() => openCreate(p.id)} className="gradient-primary text-primary-foreground">
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Adjust Balance
                </Button>
              </div>

            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {types.map((t) => {
                const used = usedFor(p.id, t.name);
                const adj = adjustedFor(p.id, t.id);
                const allocated = allocatedFor(p.id, t);
                const bal = allocated + adj - used;
                const total = allocated + adj;
                return (
                  <div key={t.id} className="rounded-lg border border-border bg-background/50 p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                      <span className="text-xs font-medium text-foreground truncate">{t.name}</span>
                    </div>
                    <p className="text-lg font-bold text-foreground">{Math.round(bal * 100) / 100}<span className="text-xs text-muted-foreground font-normal"> / {Math.round(total * 100) / 100}</span></p>
                    <p className="text-[10px] text-muted-foreground">Used {used} {adj !== 0 && <span className={adj > 0 ? "text-green-500" : "text-destructive"}>({adj > 0 ? "+" : ""}{adj} adj)</span>}</p>
                  </div>
                );
              })}
            </div>

            {userAdjustments(p.id).length > 0 && (
              <div className="border-t border-border pt-3 space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Adjustments ({year})</p>
                {userAdjustments(p.id).map((a) => {
                  const t = types.find(x => x.id === a.leave_type_id);
                  return (
                    <div key={a.id} className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={Number(a.days) > 0 ? "text-green-500 font-semibold" : "text-destructive font-semibold"}>
                          {Number(a.days) > 0 ? "+" : ""}{a.days}
                        </span>
                        <span className="text-muted-foreground">{t?.name || "—"}</span>
                        {a.reason && <span className="text-muted-foreground truncate">· {a.reason}</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button onClick={() => openEdit(a)} className="text-muted-foreground hover:text-foreground"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => handleDelete(a.id)} className="text-destructive hover:text-destructive/80"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Adjustment" : "Adjust Leave Balance"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Leave Type</label>
              <Select value={form.leave_type_id} onValueChange={(v) => setForm({ ...form, leave_type_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {types.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Days (use negative to deduct)</label>
              <input
                type="number"
                step="0.5"
                value={form.days}
                onChange={(e) => setForm({ ...form, days: parseFloat(e.target.value) || 0 })}
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Reason</label>
              <input
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="e.g. Carry forward, Bonus leave"
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <Button onClick={handleSave} className="gradient-primary text-primary-foreground flex-1">
                <Save className="h-3.5 w-3.5 mr-1.5" /> {editing ? "Save" : "Add"}
              </Button>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                <X className="h-3.5 w-3.5 mr-1.5" /> Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Leave audit */}
      <Dialog open={!!auditUser} onOpenChange={(o) => !o && setAuditUser(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              Leave Audit · {auditUser?.full_name || auditUser?.email}
              <span className="ml-2 text-xs font-normal text-muted-foreground">{year}</span>
            </DialogTitle>
          </DialogHeader>

          {auditUser && (() => {
            const uid = auditUser.id;
            const userReqs = allRequests.filter(r => r.user_id === uid);
            const userAdjs = adjustments.filter(a => a.user_id === uid);
            const timeline = [
              ...userReqs.map(r => ({
                kind: "leave" as const,
                date: r.start_date,
                at: r.created_at,
                label: `${r.leave_type} leave`,
                detail: r.is_half_day
                  ? `${fmt(r.start_date)} · ${r.half_day_period === "second_half" ? "Second half" : "First half"}`
                  : `${fmt(r.start_date)} → ${fmt(r.end_date)}`,
                days: daysUsed(r),
                status: r.status,
                reason: r.reason,
              })),
              ...userAdjs.map(a => ({
                kind: "adjustment" as const,
                date: a.created_at || `${year}-01-01`,
                at: a.created_at,
                label: `${types.find(t => t.id === a.leave_type_id)?.name || "Leave"} adjustment`,
                detail: `Applied ${fmt(a.created_at)}`,
                days: Number(a.days || 0),
                status: "adjustment",
                reason: a.reason,
              })),
            ].sort((x, y) => (y.date > x.date ? 1 : -1));

            const totalTaken = userReqs.filter(r => r.status === "approved")
              .reduce((s, r) => s + daysUsed(r), 0);
            const totalAdj = userAdjs.reduce((s, a) => s + Number(a.days || 0), 0);
            const totalBalance = types.reduce((s, t) => s + balanceFor(uid, t), 0);

            return (
              <div className="space-y-5 pt-1">
                {/* Summary chips */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Days taken", value: round2(totalTaken) },
                    { label: "Adjustments", value: `${totalAdj > 0 ? "+" : ""}${round2(totalAdj)}` },
                    { label: "Balance left", value: round2(totalBalance) },
                  ].map((s) => (
                    <div key={s.label} className="rounded-lg border border-border bg-background/50 p-3 text-center">
                      <p className="text-lg font-bold text-foreground">{s.value}</p>
                      <p className="text-[10px] text-muted-foreground">{s.label}</p>
                    </div>
                  ))}
                </div>

                {/* Per type breakdown */}
                <div className="rounded-lg border border-border overflow-hidden">
                  <div className="grid grid-cols-5 gap-2 px-3 py-2 bg-muted/40 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    <span className="col-span-2">Leave type</span>
                    <span className="text-right">Allocated</span>
                    <span className="text-right">Used</span>
                    <span className="text-right">Left</span>
                  </div>
                  {types.map((t) => (
                    <div key={t.id} className="grid grid-cols-5 gap-2 px-3 py-2 text-xs border-t border-border">
                      <span className="col-span-2 flex items-center gap-2 truncate text-foreground">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                        {t.name}
                      </span>
                      <span className="text-right text-muted-foreground">
                        {round2(allocatedFor(uid, t))}
                        {adjustedFor(uid, t.id) !== 0 && (
                          <span className={adjustedFor(uid, t.id) > 0 ? "text-green-500" : "text-destructive"}>
                            {" "}({adjustedFor(uid, t.id) > 0 ? "+" : ""}{round2(adjustedFor(uid, t.id))})
                          </span>
                        )}
                      </span>
                      <span className="text-right text-muted-foreground">{round2(usedFor(uid, t.name))}</span>
                      <span className="text-right font-semibold text-foreground">{round2(balanceFor(uid, t))}</span>
                    </div>
                  ))}
                </div>

                {/* Timeline */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Activity</p>
                  {timeline.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No leave activity recorded in {year}.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {timeline.map((e, i) => (
                        <div key={i} className="flex items-start gap-3 rounded-lg border border-border bg-background/40 px-3 py-2">
                          <div className={`mt-0.5 rounded-md p-1.5 ${e.kind === "leave" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                            {e.kind === "leave" ? <CalendarDays className="h-3.5 w-3.5" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs font-medium capitalize text-foreground">{e.label}</p>
                              {e.kind === "leave" && (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full capitalize ${
                                  e.status === "approved" ? "bg-success/10 text-success"
                                  : e.status === "pending" ? "bg-warning/10 text-warning"
                                  : "bg-muted text-muted-foreground"
                                }`}>{e.status}</span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground">{e.detail}</p>
                            {e.reason && <p className="text-[11px] text-muted-foreground truncate">· {e.reason}</p>}
                          </div>
                          <p className={`text-xs font-semibold shrink-0 ${
                            e.kind === "adjustment"
                              ? (e.days > 0 ? "text-green-500" : "text-destructive")
                              : "text-foreground"
                          }`}>
                            {e.kind === "adjustment" && e.days > 0 ? "+" : ""}{round2(e.days)}d
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>

  );
}
