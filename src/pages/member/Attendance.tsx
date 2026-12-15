import { useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MyAttendanceReport from "@/components/MyAttendanceReport";
import PlatformBadge from "@/components/PlatformBadge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, differenceInMinutes } from "date-fns";
import { Clock, AlertTriangle, CheckCircle, Timer, XCircle, X, PencilLine } from "lucide-react";
import CorrectionRequestDialog from "@/components/CorrectionRequestDialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import { getWorkTimeConfig } from "@/lib/orgDataCache";

interface WorkTimeConfig {
  shift_start: string;
  shift_end: string;
  grace_period_minutes: number;
  half_day_threshold_minutes: number;
}

const defaultConfig: WorkTimeConfig = {
  shift_start: "09:00",
  shift_end: "18:00",
  grace_period_minutes: 15,
  half_day_threshold_minutes: 240,
};

const PAGE_SIZE = 10;

function getAttendanceStatus(record: any, config: WorkTimeConfig) {
  const clockIn = new Date(record.clock_in);
  const clockInTime = clockIn.getHours() * 60 + clockIn.getMinutes();

  const [sh, sm] = config.shift_start.split(":").map(Number);
  const shiftStartMin = sh * 60 + sm;

  if (!record.clock_out) {
    return { label: "No Clock Out", color: "bg-destructive/15 text-destructive border border-destructive/30", icon: XCircle };
  }

  const clockOut = new Date(record.clock_out);
  const totalMins = differenceInMinutes(clockOut, clockIn);

  if (totalMins < config.half_day_threshold_minutes / 2) {
    return { label: "Absent", color: "bg-destructive/15 text-destructive border border-destructive/30", icon: XCircle };
  }

  if (totalMins < config.half_day_threshold_minutes) {
    return { label: "Half Day", color: "bg-warning/15 text-warning border border-warning/30", icon: Timer };
  }

  const lateBy = clockInTime - shiftStartMin;
  if (lateBy > config.grace_period_minutes) {
    const lateH = Math.floor(lateBy / 60);
    const lateM = lateBy % 60;
    const lateLabel = lateH > 0 ? `${lateH}h ${lateM}m` : `${lateM}m`;
    return { label: `Late (${lateLabel})`, color: "bg-warning/15 text-warning border border-warning/30", icon: AlertTriangle };
  }

  return { label: "On Time", color: "bg-success/15 text-success border border-success/30", icon: CheckCircle };
}

export default function Attendance() {
  const { user } = useAuth();
  const [records, setRecords] = useState<any[]>([]);
  const [config, setConfig] = useState<WorkTimeConfig>(defaultConfig);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from("attendance").select("id, clock_in, clock_out, status, notes, is_wfh, platform").eq("user_id", user.id)
        .order("clock_in", { ascending: false }).limit(500),
      getWorkTimeConfig<WorkTimeConfig>("shift_start, shift_end, grace_period_minutes, half_day_threshold_minutes"),
    ]).then(([attRes, cfgRes]) => {
      setRecords(attRes.data || []);
      if (cfgRes) setConfig(cfgRes as WorkTimeConfig);
    });
  }, [user]);

  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [corrRecord, setCorrRecord] = useState<any | null>(null);
  const loadPending = () => {
    if (!user) return;
    supabase.from("attendance_correction_requests" as any).select("attendance_id").eq("user_id", user.id).limit(100)
      .then(({ data }) => setPendingIds(new Set(((data as any[]) || []).map((d) => d.attendance_id).filter(Boolean))));
  };
  useEffect(loadPending, [user]);

  const getHoursWorked = (record: any) => {
    if (!record.clock_out) return "";
    const mins = differenceInMinutes(new Date(record.clock_out), new Date(record.clock_in));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const d = new Date(r.clock_in);
      const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      if (fromDate) {
        const f = new Date(fromDate).getTime();
        if (day < f) return false;
      }
      if (toDate) {
        const t = new Date(toDate).getTime();
        if (day > t) return false;
      }
      return true;
    });
  }, [records, fromDate, toDate]);

  useEffect(() => { setPage(1); }, [fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const clearFilters = () => { setFromDate(""); setToDate(""); };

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
    <div className="space-y-4 md:space-y-6 pb-[env(safe-area-inset-bottom)]">
      <div>
        <h1 className="text-xl md:text-2xl font-display font-bold text-foreground">Attendance Log</h1>
        <p className="text-xs md:text-sm text-muted-foreground mt-1">Your personal attendance history</p>
      </div>

      <Tabs defaultValue="daily" className="space-y-4">
        <TabsList>
          <TabsTrigger value="daily">Daily Logs</TabsTrigger>
          <TabsTrigger value="report">Attendance Report</TabsTrigger>
        </TabsList>
        <TabsContent value="report">
          <MyAttendanceReport records={records} config={config} />
        </TabsContent>
        <TabsContent value="daily" className="space-y-4 md:space-y-6">
      <div className="glow-card rounded-xl p-3 md:p-4">
        <div className="grid grid-cols-2 md:flex md:items-end gap-2 md:gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <label className="text-[11px] md:text-xs font-medium text-muted-foreground">From</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full md:w-44 h-10 text-sm" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <label className="text-[11px] md:text-xs font-medium text-muted-foreground">To</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full md:w-44 h-10 text-sm" />
          </div>
          <div className="col-span-2 flex items-center justify-between md:ml-auto gap-2">
            {(fromDate || toDate) ? (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 h-8 px-2">
                <X className="h-3 w-3" /> Clear
              </Button>
            ) : <span />}
            <div className="text-[11px] md:text-xs text-muted-foreground">
              {filtered.length} record{filtered.length === 1 ? "" : "s"}
            </div>
          </div>
        </div>
      </div>

      <div className="glow-card rounded-xl overflow-hidden">
        {paged.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No attendance records.</p>
        ) : (
          <div className="divide-y divide-border">
            {paged.map((r) => {
              const status = getAttendanceStatus(r, config);
              const StatusIcon = status.icon;
              return (
                <div key={r.id} className="flex items-start sm:items-center justify-between gap-3 px-3 md:px-6 py-3 md:py-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${r.clock_out ? "bg-success/10" : "bg-destructive/10"}`}>
                      <Clock className={`h-4 w-4 ${r.clock_out ? "text-success" : "text-destructive"}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        <span className="sm:hidden">{format(new Date(r.clock_in), "EEE, MMM dd")}</span>
                        <span className="hidden sm:inline">{format(new Date(r.clock_in), "EEEE, MMM dd yyyy")}</span>
                      </p>
                      <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                        In: {format(new Date(r.clock_in), "hh:mm a")}
                        {r.clock_out ? `, Out: ${format(new Date(r.clock_out), "hh:mm a")}` : ""}
                        {" "}<PlatformBadge platform={r.platform} />
                      </p>
                      <div className="sm:hidden mt-1.5 flex items-center gap-2 flex-wrap">
                        {r.clock_out && <span className="text-xs font-semibold text-foreground">{getHoursWorked(r)}</span>}
                        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${status.color}`}>
                          <StatusIcon className="h-3 w-3" />
                          {status.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="hidden sm:flex text-right items-center gap-3 shrink-0">
                    {r.clock_out && <p className="text-sm font-medium text-foreground">{getHoursWorked(r)}</p>}
                    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full ${status.color}`}>
                      <StatusIcon className="h-3 w-3" />
                      {status.label}
                    </span>
                  </div>
                  {pendingIds.has(r.id) ? (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-1 rounded-full bg-warning/10 text-warning">Correction pending</span>
                  ) : (
                    <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-primary"
                      aria-label="Request correction" title="Request correction" onClick={() => setCorrRecord(r)}>
                      <PencilLine className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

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
        </TabsContent>
      </Tabs>
      {user && (
        <CorrectionRequestDialog
          open={!!corrRecord}
          onOpenChange={(o) => { if (!o) setCorrRecord(null); }}
          userId={user.id}
          record={corrRecord}
          onSubmitted={loadPending}
        />
      )}
    </div>
  );
}
