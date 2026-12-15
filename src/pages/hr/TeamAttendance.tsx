import { useEffect, useMemo, useState } from "react";
import PlatformBadge from "@/components/PlatformBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AttendanceReport from "@/components/AttendanceReport";
import CorrectionRequestsAdmin from "@/components/CorrectionRequestsAdmin";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, differenceInHours, differenceInMinutes } from "date-fns";
import { Clock, Plus, Pencil, Trash2, Search, CalendarOff, CheckCircle, AlertTriangle, Timer, XCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getActiveLeaveTypes, getWorkTimeConfig, getHolidaysAll } from "@/lib/orgDataCache";
import { cumulativeAllocation, countLeaveDays, clipLeaveToYear, offDayIndexSet, type LeaveTypeConfig } from "@/lib/leaveAllocation";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis,
} from "@/components/ui/pagination";

interface AttendanceRecord {
  id: string;
  user_id: string;
  clock_in: string;
  platform?: string | null;
  clock_out: string | null;
  status: string;
  notes: string | null;
  profiles?: { full_name: string };
}

interface Profile {
  id: string;
  full_name: string;
  joined_at?: string | null;
}

interface WorkTimeConfig {
  shift_start: string;
  shift_end: string;
  grace_period_minutes: number;
  half_day_threshold_minutes: number;
}

function getAttendanceStatus(record: AttendanceRecord, config: WorkTimeConfig) {
  const clockIn = new Date(record.clock_in);
  const clockInMins = clockIn.getHours() * 60 + clockIn.getMinutes();
  const [sh, sm] = config.shift_start.split(":").map(Number);
  const shiftStartMin = sh * 60 + sm;

  if (!record.clock_out) {
    return { label: "No Clock Out", color: "bg-destructive/15 text-destructive border border-destructive/30", icon: XCircle };
  }

  const totalMins = differenceInMinutes(new Date(record.clock_out), clockIn);

  if (totalMins < config.half_day_threshold_minutes / 2) {
    return { label: "Absent", color: "bg-destructive/15 text-destructive border border-destructive/30", icon: XCircle };
  }
  if (totalMins < config.half_day_threshold_minutes) {
    return { label: "Half Day", color: "bg-warning/15 text-warning border border-warning/30", icon: Timer };
  }

  const lateBy = clockInMins - shiftStartMin;
  if (lateBy > config.grace_period_minutes) {
    const lateH = Math.floor(lateBy / 60);
    const lateM = lateBy % 60;
    const lateLabel = lateH > 0 ? `${lateH}h ${lateM}m` : `${lateM}m`;
    return { label: `Late (${lateLabel})`, color: "bg-warning/15 text-warning border border-warning/30", icon: AlertTriangle };
  }

  return { label: "On Time", color: "bg-success/15 text-success border border-success/30", icon: CheckCircle };
}

const PAGE_SIZE = 10;

function DailyLogs() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [search, setSearch] = useState("");
  const [filterMember, setFilterMember] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [config, setConfig] = useState<WorkTimeConfig>({ shift_start: "09:00", shift_end: "18:00", grace_period_minutes: 15, half_day_threshold_minutes: 240 });
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ user_id: "", clock_in_date: "", clock_in_time: "", clock_out_date: "", clock_out_time: "", notes: "" });

  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({ user_id: "", date: "", leave_type: "" as string, is_half_day: false, half_day_period: "first_half" as "first_half" | "second_half" });
  const [leaveTypes, setLeaveTypes] = useState<(LeaveTypeConfig & { id: string; name: string; max_days: number; color: string })[]>([]);
  const [usedLeaves, setUsedLeaves] = useState<Record<string, Record<string, number>>>({});
  const [adjustments, setAdjustments] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => { fetchAll(); }, [filterMember]);

  const fetchAll = async () => {
    const year = new Date().getFullYear();
    let attQuery = supabase.from("attendance").select("id, user_id, clock_in, clock_out, status, notes, platform").order("clock_in", { ascending: false });
    if (filterMember && filterMember !== "all") {
      attQuery = attQuery.eq("user_id", filterMember).limit(1000);
    } else {
      attQuery = attQuery.limit(2000);
    }
    const [recRes, memRes, cfgRes, offRes, holiRes, ltRes, lrRes, adjRes] = await Promise.all([
      attQuery,
      supabase.from("profiles").select("id, full_name, joined_at"),
      getWorkTimeConfig<WorkTimeConfig>("shift_start, shift_end, grace_period_minutes, half_day_threshold_minutes"),
      getWorkTimeConfig<{ off_days: string[] }>("off_days"),
      getHolidaysAll(),
      getActiveLeaveTypes(),
      (supabase as any).from("leave_requests").select("user_id, leave_type, start_date, end_date, is_half_day, status").eq("status", "approved").lte("start_date", `${year}-12-31`).gte("end_date", `${year}-01-01`),
      (supabase as any).from("leave_balance_adjustments").select("user_id, leave_type_id, days").eq("year", year),
    ]);
    const profileMap: Record<string, string> = {};
    ((memRes.data as Profile[]) || []).forEach((p) => { profileMap[p.id] = p.full_name; });
    const recs = ((recRes.data) || []).map((r: any) => ({
      ...r,
      profiles: { full_name: profileMap[r.user_id] || "Unknown" },
    }));
    setRecords(recs as AttendanceRecord[]);
    setMembers((memRes.data as Profile[]) || []);
    if (cfgRes) setConfig(cfgRes as WorkTimeConfig);
    setLeaveTypes((ltRes as any[]) || []);

    const typeIdByName: Record<string, string> = {};
    ((ltRes as any[]) || []).forEach((t) => { typeIdByName[(t.name || "").toLowerCase()] = t.id; });

    const offDaysForLeave = offDayIndexSet((offRes as any)?.off_days);
    const holidaySetForLeave = new Set<string>(((holiRes as any[]) || []).map((h: any) => String(h.date).slice(0, 10)));

    const used: Record<string, Record<string, number>> = {};
    ((lrRes.data as any[]) || []).map((l) => clipLeaveToYear(l, year)).forEach((lr) => {
      const days = countLeaveDays(lr.start_date, lr.end_date, !!lr.is_half_day, offDaysForLeave, holidaySetForLeave);
      const typeName = (lr.leave_type || "").toLowerCase();
      const typeId = typeIdByName[typeName];
      const typeConfig = ((ltRes as any[]) || []).find((t) => (t.name || "").toLowerCase() === typeName);
      if (!typeId || typeConfig?.is_paid === false) return;
      if (!used[lr.user_id]) used[lr.user_id] = {};
      used[lr.user_id][typeId] = (used[lr.user_id][typeId] || 0) + days;
    });
    setUsedLeaves(used);

    const adj: Record<string, Record<string, number>> = {};
    ((adjRes.data as any[]) || []).forEach((a) => {
      if (!adj[a.user_id]) adj[a.user_id] = {};
      adj[a.user_id][a.leave_type_id] = (adj[a.user_id][a.leave_type_id] || 0) + Number(a.days || 0);
    });
    setAdjustments(adj);
  };

  const getAllocated = (userId: string, lt: LeaveTypeConfig) => {
    const p = members.find((m) => m.id === userId);
    return cumulativeAllocation(lt, p?.joined_at ?? null, new Date());
  };

  const getBalance = (userId: string, lt: (LeaveTypeConfig & { id: string })) => {
    const allocated = getAllocated(userId, lt);
    const used = usedLeaves[userId]?.[lt.id] || 0;
    const adj = adjustments[userId]?.[lt.id] || 0;
    return Math.round((allocated + adj - used) * 100) / 100;
  };

  const getHours = (r: AttendanceRecord) => {
    if (!r.clock_out) return "—";
    const mins = differenceInMinutes(new Date(r.clock_out), new Date(r.clock_in));
    return `${(mins / 60).toFixed(1)}h`;
  };

  const openAdd = () => {
    setEditId(null);
    const now = new Date();
    setForm({ user_id: "", clock_in_date: format(now, "yyyy-MM-dd"), clock_in_time: "09:00", clock_out_date: format(now, "yyyy-MM-dd"), clock_out_time: "18:00", notes: "" });
    setDialogOpen(true);
  };

  const openEdit = (r: AttendanceRecord) => {
    setEditId(r.id);
    const cin = new Date(r.clock_in);
    const cout = r.clock_out ? new Date(r.clock_out) : null;
    setForm({
      user_id: r.user_id,
      clock_in_date: format(cin, "yyyy-MM-dd"),
      clock_in_time: format(cin, "HH:mm"),
      clock_out_date: cout ? format(cout, "yyyy-MM-dd") : format(cin, "yyyy-MM-dd"),
      clock_out_time: cout ? format(cout, "HH:mm") : "",
      notes: r.notes || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.user_id || !form.clock_in_date || !form.clock_in_time) {
      toast({ title: "Please fill required fields", variant: "destructive" }); return;
    }
    const clock_in = new Date(`${form.clock_in_date}T${form.clock_in_time}`).toISOString();
    const clock_out = form.clock_out_time ? new Date(`${form.clock_out_date || form.clock_in_date}T${form.clock_out_time}`).toISOString() : null;
    if (editId) {
      const { error } = await supabase.from("attendance").update({ clock_in, clock_out, notes: form.notes || null }).eq("id", editId);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Record updated" });
    } else {
      const { error } = await supabase.from("attendance").insert({ user_id: form.user_id, clock_in, clock_out, notes: form.notes || null });
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      toast({ title: "Record added" });
    }
    setDialogOpen(false);
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("attendance").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Record deleted" });
    fetchAll();
  };

  const handleMarkLeave = async () => {
    if (!leaveForm.user_id || !leaveForm.date) {
      toast({ title: "Please fill all fields", variant: "destructive" }); return;
    }
    const { error } = await supabase.from("leave_requests").insert({
      user_id: leaveForm.user_id, start_date: leaveForm.date, end_date: leaveForm.date,
      leave_type: (leaveForm.leave_type || "").toLowerCase() as any, status: "approved" as any,
      is_half_day: leaveForm.is_half_day,
      half_day_period: leaveForm.is_half_day ? leaveForm.half_day_period : null,
      reviewed_by: user!.id, reviewed_at: new Date().toISOString(),
    } as any);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Leave marked" });
    setLeaveDialogOpen(false);
    fetchAll();
  };

  useEffect(() => { setPage(1); }, [search, filterMember, fromDate, toDate]);

  const filtered = records.filter((r) => {
    const name = r.profiles?.full_name || "";
    if (search && !name.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterMember !== "all" && r.user_id !== filterMember) return false;
    const d = new Date(r.clock_in);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if (fromDate && day < new Date(fromDate).getTime()) return false;
    if (toDate && day > new Date(toDate).getTime()) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const pages: (number | "ellipsis")[] = [];
    const add = (n: number) => pages.push(n);
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) add(i);
    } else {
      add(1);
      if (currentPage > 3) pages.push("ellipsis");
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) add(i);
      if (currentPage < totalPages - 2) pages.push("ellipsis");
      add(totalPages);
    }
    return pages;
  }, [totalPages, currentPage]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Clock className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-display font-bold text-foreground">Team Attendance</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { setLeaveForm({ user_id: "", date: format(new Date(), "yyyy-MM-dd"), leave_type: leaveTypes[0]?.name || "", is_half_day: false, half_day_period: "first_half" }); setLeaveDialogOpen(true); }} className="gap-2">
            <CalendarOff className="h-4 w-4" /> Mark Leave
          </Button>
          <Button onClick={openAdd} className="gradient-primary text-primary-foreground gap-2">
            <Plus className="h-4 w-4" /> Add Record
          </Button>
        </div>
      </div>

      <div className="liquid-glass rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={filterMember} onValueChange={setFilterMember}>
            <SelectTrigger className="w-full sm:w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Members</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.full_name || m.id.slice(0, 8)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:items-end gap-2 sm:gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground">From</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full sm:w-44 h-10 text-sm" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <label className="text-[11px] font-medium text-muted-foreground">To</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full sm:w-44 h-10 text-sm" />
          </div>
          <div className="col-span-2 flex items-center justify-between sm:ml-auto gap-2">
            {(fromDate || toDate) ? (
              <Button variant="ghost" size="sm" onClick={() => { setFromDate(""); setToDate(""); }} className="gap-1 h-8 px-2">
                <X className="h-3 w-3" /> Clear
              </Button>
            ) : <span />}
            <div className="text-[11px] text-muted-foreground">{filtered.length} record{filtered.length === 1 ? "" : "s"}</div>
          </div>
        </div>
      </div>

      {paged.length === 0 ? (
        <p className="text-sm text-muted-foreground">No attendance records found.</p>
      ) : (
        <div className="space-y-3">
          {paged.map((r) => {
            const status = getAttendanceStatus(r, config);
            const StatusIcon = status.icon;
            return (
              <div key={r.id} className="liquid-glass rounded-xl px-5 py-4 flex items-center gap-5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{r.profiles?.full_name || "Unknown"}</p>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${status.color}`}>
                      <StatusIcon className="h-3 w-3" />
                      {status.label}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(r.clock_in), "EEEE, MMM dd, yyyy")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    In: {format(new Date(r.clock_in), "hh:mm a")} <PlatformBadge platform={r.platform} />
                    {r.clock_out ? ` — Out: ${format(new Date(r.clock_out), "hh:mm a")}` : " — Still active"}
                  </p>
                </div>
                <span className={`text-sm font-bold font-display ${r.clock_out ? "text-foreground" : "text-muted-foreground"}`}>
                  {getHours(r)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => { setLeaveForm({ user_id: r.user_id, date: format(new Date(r.clock_in), "yyyy-MM-dd"), leave_type: leaveTypes[0]?.name || "", is_half_day: false, half_day_period: "first_half" }); setLeaveDialogOpen(true); }} className="text-muted-foreground hover:text-warning transition-colors p-1.5" title="Mark Leave">
                    <CalendarOff className="h-4 w-4" />
                  </button>
                  <button onClick={() => openEdit(r)} className="text-muted-foreground hover:text-foreground transition-colors p-1.5" title="Edit">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => handleDelete(r.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5" title="Delete">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <Pagination>
          <PaginationContent className="flex-wrap justify-center gap-1">
            <PaginationItem>
              <PaginationPrevious
                onClick={(e) => { e.preventDefault(); if (currentPage > 1) setPage(currentPage - 1); }}
                className={`h-9 px-2 sm:px-3 ${currentPage === 1 ? "pointer-events-none opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              />
            </PaginationItem>
            {pageNumbers.map((p, idx) =>
              p === "ellipsis" ? (
                <PaginationItem key={`e-${idx}`}><PaginationEllipsis /></PaginationItem>
              ) : (
                <PaginationItem key={p}>
                  <PaginationLink
                    isActive={p === currentPage}
                    onClick={(e) => { e.preventDefault(); setPage(p); }}
                    className="cursor-pointer h-9 w-9"
                  >
                    {p}
                  </PaginationLink>
                </PaginationItem>
              )
            )}
            <PaginationItem>
              <PaginationNext
                onClick={(e) => { e.preventDefault(); if (currentPage < totalPages) setPage(currentPage + 1); }}
                className={`h-9 px-2 sm:px-3 ${currentPage === totalPages ? "pointer-events-none opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editId ? "Edit Attendance" : "Add Attendance Record"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {!editId && (
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Employee</label>
                <Select value={form.user_id} onValueChange={(v) => setForm({ ...form, user_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (<SelectItem key={m.id} value={m.id}>{m.full_name || m.id.slice(0, 8)}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-sm font-medium text-foreground mb-1.5 block">Clock In Date</label><Input type="date" value={form.clock_in_date} onChange={(e) => setForm({ ...form, clock_in_date: e.target.value })} /></div>
              <div><label className="text-sm font-medium text-foreground mb-1.5 block">Clock In Time</label><Input type="time" value={form.clock_in_time} onChange={(e) => setForm({ ...form, clock_in_time: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-sm font-medium text-foreground mb-1.5 block">Clock Out Date</label><Input type="date" value={form.clock_out_date} onChange={(e) => setForm({ ...form, clock_out_date: e.target.value })} /></div>
              <div><label className="text-sm font-medium text-foreground mb-1.5 block">Clock Out Time</label><Input type="time" value={form.clock_out_time} onChange={(e) => setForm({ ...form, clock_out_time: e.target.value })} /></div>
            </div>
            <div><label className="text-sm font-medium text-foreground mb-1.5 block">Notes</label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes" /></div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} className="gradient-primary text-primary-foreground">{editId ? "Update" : "Add"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark Leave</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Employee</label>
              <Select value={leaveForm.user_id} onValueChange={(v) => setLeaveForm({ ...leaveForm, user_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                <SelectContent>{members.map((m) => (<SelectItem key={m.id} value={m.id}>{m.full_name || m.id.slice(0, 8)}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div><label className="text-sm font-medium text-foreground mb-1.5 block">Date</label><Input type="date" value={leaveForm.date} onChange={(e) => setLeaveForm({ ...leaveForm, date: e.target.value })} /></div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Leave Type</label>
              <Select value={leaveForm.leave_type} onValueChange={(v) => setLeaveForm({ ...leaveForm, leave_type: v })}>
                <SelectTrigger><SelectValue placeholder="Select leave type" /></SelectTrigger>
                <SelectContent>
                  {leaveTypes.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground">No leave types configured</div>
                  ) : leaveTypes.map((lt) => {
                    const allocated = leaveForm.user_id ? getAllocated(leaveForm.user_id, lt) : lt.max_days;
                    const balance = leaveForm.user_id ? getBalance(leaveForm.user_id, lt) : lt.max_days;
                    const total = Math.round(allocated * 100) / 100;
                    return (
                      <SelectItem key={lt.id} value={lt.name}>
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: lt.color }} />
                          <span>{lt.name}</span>
                          <span className="text-xs text-muted-foreground ml-1">
                            {lt.is_paid === false ? "Unpaid · no balance used" : leaveForm.user_id ? `${balance}/${total} left` : `${lt.max_days} days/yr`}
                          </span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={leaveForm.is_half_day}
                  onChange={(e) => setLeaveForm({ ...leaveForm, is_half_day: e.target.checked })}
                  className="h-4 w-4 rounded border-border"
                />
                Half day
              </label>
              {leaveForm.is_half_day && (
                <Select value={leaveForm.half_day_period} onValueChange={(v) => setLeaveForm({ ...leaveForm, half_day_period: v as "first_half" | "second_half" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="first_half">First Half</SelectItem>
                    <SelectItem value="second_half">Second Half</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setLeaveDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleMarkLeave} className="gradient-primary text-primary-foreground">Mark Leave</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function TeamAttendance() {
  return (
    <Tabs defaultValue="logs" className="space-y-6">
      <TabsList>
        <TabsTrigger value="logs">Daily Logs</TabsTrigger>
        <TabsTrigger value="report">Attendance Report</TabsTrigger>
        <TabsTrigger value="corrections">Correction Requests</TabsTrigger>
      </TabsList>
      <TabsContent value="logs"><DailyLogs /></TabsContent>
      <TabsContent value="report"><AttendanceReport /></TabsContent>
      <TabsContent value="corrections"><CorrectionRequestsAdmin /></TabsContent>
    </Tabs>
  );
}
