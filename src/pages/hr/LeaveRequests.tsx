import { useEffect, useState } from "react";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { format, differenceInCalendarDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { Check, X, CalendarDays, Pencil } from "lucide-react";
import { getActiveLeaveTypes, getWorkTimeConfig, getHolidaysAll } from "@/lib/orgDataCache";
import { countLeaveDays, offDayIndexSet } from "@/lib/leaveAllocation";
import { canEditApprovedLeaveType, canWithdrawApprovedLeave } from "@/lib/leaveCorrections";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PAGE_SIZE = 10;

const formatLeaveDays = (d: number) => (d === 0.5 ? "0.5 day" : `${d} ${d === 1 ? "day" : "days"}`);

export default function LeaveRequests() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState<any[]>([]);
  const [filter, setFilter] = useState("pending");
  const [page, setPage] = useState(1);
  const [offSet, setOffSet] = useState<Set<number>>(() => offDayIndexSet(null));
  const [holidaySet, setHolidaySet] = useState<Set<string>>(new Set());
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [correctingRequest, setCorrectingRequest] = useState<any | null>(null);
  const [correctedLeaveType, setCorrectedLeaveType] = useState("");
  const [savingCorrection, setSavingCorrection] = useState(false);

  useEffect(() => {
    fetchRequests();
  }, []);

  // Off days + holidays drive the day count, so it matches what the member saw when applying.
  useEffect(() => {
    Promise.all([getWorkTimeConfig("off_days"), getHolidaysAll()])
      .then(([wtc, holidays]) => {
        setOffSet(offDayIndexSet(wtc?.off_days));
        setHolidaySet(new Set((holidays || []).map((h: any) => String(h.date).slice(0, 10))));
      })
      .catch(() => {});

    getActiveLeaveTypes()
      .then((types) => setLeaveTypes(types || []))
      .catch(() => {
        toast({ title: "Could not load leave types", description: "Leave-type correction is unavailable right now.", variant: "destructive" });
      });
  }, []);

  const daysFor = (req: any) =>
    countLeaveDays(req.start_date, req.end_date, !!req.is_half_day, offSet, holidaySet);

  const spanFor = (req: any) =>
    differenceInCalendarDays(new Date(req.end_date || req.start_date), new Date(req.start_date)) + 1;

  useEffect(() => {
    setPage(1);
  }, [filter]);

  const fetchRequests = async () => {
    const { data: leaveData, error: leaveError } = await supabase
      .from("leave_requests")
      .select("id, user_id, leave_type, start_date, end_date, reason, status, reviewed_by, reviewed_at, created_at, is_half_day, half_day_period")
      .order("created_at", { ascending: false });

    if (leaveError) {
      toast({ title: "Error", description: leaveError.message, variant: "destructive" });
      setRequests([]);
      return;
    }

    const userIds = Array.from(new Set((leaveData || []).map((r) => r.user_id).filter(Boolean)));
    const reviewerIds = Array.from(new Set((leaveData || []).map((r) => r.reviewed_by).filter(Boolean)));
    const allProfileIds = Array.from(new Set([...userIds, ...reviewerIds]));

    let profileMap: Record<string, any> = {};
    if (allProfileIds.length > 0) {
      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("id, full_name, email, position")
        .in("id", allProfileIds);

      if (profilesError) {
        toast({ title: "Warning", description: "Could not load profile details for some requests." });
      } else {
        profileMap = Object.fromEntries((profilesData || []).map((p) => [p.id, p]));
      }
    }

    setRequests((leaveData || []).map((req) => ({
      ...req,
      profiles: profileMap[req.user_id] || null,
      reviewer: profileMap[req.reviewed_by] || null,
    })));
  };

  const handleAction = async (id: string, status: "approved" | "rejected") => {
    const { error } = await supabase
      .from("leave_requests")
      .update({
        status,
        reviewed_by: user!.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: status === "approved" ? "Approved" : "Rejected", description: `Leave request ${status}` });
    fetchRequests();
  };

  const filtered = filter === "all" ? requests : requests.filter((r) => r.status === filter);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const withdrawApproved = async (id: string) => {
    if (!confirm("Withdraw this approved leave? It will be removed from the team calendar.")) return;
    const { data, error } = await (supabase as any)
      .from("leave_requests")
      .update({ status: "withdrawn" })
      .eq("id", id)
      .eq("status", "approved")
      .select("id, status");
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    if (!data || data.length === 0) {
      toast({ title: "Could not withdraw", description: "This leave is no longer approved or you may not have permission.", variant: "destructive" });
      return;
    }
    toast({ title: "Withdrawn", description: "Approved leave has been withdrawn" });
    fetchRequests();
  };

  const openLeaveTypeCorrection = (req: any) => {
    setCorrectingRequest(req);
    setCorrectedLeaveType(String(req.leave_type || "").toLowerCase());
  };

  const saveLeaveTypeCorrection = async () => {
    if (!correctingRequest || !correctedLeaveType) return;
    setSavingCorrection(true);
    const { data, error } = await (supabase as any)
      .from("leave_requests")
      .update({ leave_type: correctedLeaveType })
      .eq("id", correctingRequest.id)
      .eq("status", "approved")
      .select("id, leave_type");
    setSavingCorrection(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    if (!data || data.length === 0) {
      toast({ title: "Could not update", description: "This leave is no longer approved or you may not have permission.", variant: "destructive" });
      return;
    }

    const previousTypeName = leaveTypes.find(
      (type) => String(type.name || "").toLowerCase() === String(correctingRequest.leave_type || "").toLowerCase(),
    )?.name || correctingRequest.leave_type;
    const correctedTypeName = leaveTypes.find(
      (type) => String(type.name || "").toLowerCase() === correctedLeaveType,
    )?.name || correctedLeaveType;
    toast({
      title: "Leave type corrected",
      description: `${leaveTypeLabel(previousTypeName)} changed to ${leaveTypeLabel(correctedTypeName)}. Balances now use the corrected type.`,
    });
    setCorrectingRequest(null);
    await fetchRequests();
  };

  const correctionTypeOptions = correctingRequest && !leaveTypes.some(
    (type) => String(type.name || "").toLowerCase() === String(correctingRequest.leave_type || "").toLowerCase(),
  )
    ? [{ id: `current-${correctingRequest.id}`, name: correctingRequest.leave_type }, ...leaveTypes]
    : leaveTypes;

  const statusColors: Record<string, string> = {
    pending: "bg-warning/10 text-warning",
    approved: "bg-success/10 text-success",
    rejected: "bg-destructive/10 text-destructive",
    withdrawn: "bg-muted text-muted-foreground",
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Leave Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">Review and manage employee leave requests</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {["pending", "approved", "rejected", "all"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
              filter === s ? "bg-primary/10 text-primary" : "bg-muted/50 text-muted-foreground hover:text-foreground"
            }`}
          >
            {s} ({s === "all" ? requests.length : requests.filter((r) => r.status === s).length})
          </button>
        ))}
      </div>

      <div className="glow-card rounded-xl">
        {paged.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No requests found.</p>
        ) : (
          <div className="divide-y divide-border">
            {paged.map((req) => (
              <div key={req.id} className="p-4 md:p-6 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-primary text-xs font-medium">
                        {(req.profiles?.full_name || "?").charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{req.profiles?.full_name || req.profiles?.email}</p>
                        {req.profiles?.position && <p className="text-xs text-muted-foreground">{req.profiles.position}</p>}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground capitalize mt-2">
                      {leaveTypeLabel(req.leave_type)}
                      {req.is_half_day ? ` (${req.half_day_period === "second_half" ? "Second Half" : "First Half"})` : ""}
                      {" "}· {format(new Date(req.start_date), "MMM dd")}
                      {!req.is_half_day && ` – ${format(new Date(req.end_date), "MMM dd, yyyy")}`}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                        <CalendarDays className="h-3 w-3" />
                        {formatLeaveDays(daysFor(req))}
                      </span>
                      {leaveTypes.find((type) => String(type.name || "").toLowerCase() === String(req.leave_type || "").toLowerCase())?.is_paid === false && (
                        <span className="inline-flex items-center rounded-full bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning">
                          Unpaid · payroll deduction
                        </span>
                      )}
                      {!req.is_half_day && spanFor(req) > daysFor(req) && (
                        <span className="text-[10px] text-muted-foreground">
                          of {spanFor(req)} calendar days — weekends &amp; holidays not counted
                        </span>
                      )}
                    </div>
                    {req.reason && <p className="text-xs text-muted-foreground italic">"{req.reason}"</p>}
                    {req.reviewer && req.status !== "pending" && (
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {req.status === "approved" ? "Approved" : req.status === "rejected" ? "Rejected" : "Updated"} by{" "}
                        <span className="font-medium text-foreground">{req.reviewer.full_name || req.reviewer.email}</span>
                        {req.reviewed_at && (
                          <span> on {format(new Date(req.reviewed_at), "MMM dd, yyyy")}</span>
                        )}
                      </p>
                    )}
                  </div>
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full capitalize ${statusColors[req.status]}`}>
                    {req.status}
                  </span>
                </div>

                {req.status === "pending" && (
                  <div className="flex items-center gap-2 pt-2">
                    <Button size="sm" onClick={() => handleAction(req.id, "approved")} className="bg-success hover:bg-success/90 text-success-foreground">
                      <Check className="h-3 w-3 mr-1" /> Approve
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => handleAction(req.id, "rejected")}>
                      <X className="h-3 w-3 mr-1" /> Reject
                    </Button>
                  </div>
                )}
                {(canEditApprovedLeaveType(req.status) || canWithdrawApprovedLeave(req.status, req.start_date, { allowPast: true })) && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {canEditApprovedLeaveType(req.status) && (
                      <Button size="sm" variant="outline" onClick={() => openLeaveTypeCorrection(req)}>
                        <Pencil className="h-3 w-3 mr-1" /> Edit Type
                      </Button>
                    )}
                    {canWithdrawApprovedLeave(req.status, req.start_date, { allowPast: true }) && (
                      <Button size="sm" variant="outline" onClick={() => withdrawApproved(req.id)}>
                        <X className="h-3 w-3 mr-1" /> Withdraw
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <p>
            Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
              Previous
            </Button>
            <span className="px-2">
              Page {currentPage} of {totalPages}
            </span>
            <Button size="sm" variant="outline" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(correctingRequest)}
        onOpenChange={(open) => {
          if (!open && !savingCorrection) setCorrectingRequest(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Correct leave type</DialogTitle>
            <DialogDescription>
              Change only the leave type. The dates, reason, and original approval remain unchanged.
            </DialogDescription>
          </DialogHeader>
          {correctingRequest && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg bg-muted/40 p-3 text-sm">
                <p className="font-medium text-foreground">{correctingRequest.profiles?.full_name || correctingRequest.profiles?.email}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {format(new Date(correctingRequest.start_date), "MMM dd, yyyy")}
                  {!correctingRequest.is_half_day && ` – ${format(new Date(correctingRequest.end_date), "MMM dd, yyyy")}`}
                  {" "}· {formatLeaveDays(daysFor(correctingRequest))}
                </p>
              </div>
              <div className="space-y-2">
                <label htmlFor="corrected-leave-type" className="text-sm font-medium text-foreground">Correct leave type</label>
                <Select value={correctedLeaveType} onValueChange={setCorrectedLeaveType} disabled={savingCorrection}>
                  <SelectTrigger id="corrected-leave-type">
                    <SelectValue placeholder="Select leave type" />
                  </SelectTrigger>
                  <SelectContent>
                    {correctionTypeOptions.map((type) => {
                      const value = String(type.name || "").toLowerCase();
                      return <SelectItem key={type.id} value={value}>{leaveTypeLabel(type.name)}</SelectItem>;
                    })}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground">Leave balances recalculate automatically after saving.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={savingCorrection} onClick={() => setCorrectingRequest(null)}>Cancel</Button>
            <Button
              disabled={
                savingCorrection ||
                !correctedLeaveType ||
                correctedLeaveType === String(correctingRequest?.leave_type || "").toLowerCase()
              }
              onClick={saveLeaveTypeCorrection}
            >
              {savingCorrection ? "Saving…" : "Save correction"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
