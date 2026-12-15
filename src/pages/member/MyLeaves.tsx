import { useEffect, useState } from "react";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { canWithdrawApprovedLeave } from "@/lib/leaveCorrections";
import { invalidateLeaveSummary } from "@/lib/dashboardData";

const statusColors: Record<string, string> = {
  pending: "bg-warning/10 text-warning",
  approved: "bg-success/10 text-success",
  rejected: "bg-destructive/10 text-destructive",
  withdrawn: "bg-muted text-muted-foreground",
};

export default function MyLeaves() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    fetchLeaves();
  }, [user]);

  const fetchLeaves = async () => {
    const { data } = await supabase
      .from("leave_requests")
      .select("id, leave_type, start_date, end_date, reason, status, is_half_day, half_day_period, created_at")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: false });
    setLeaves(data || []);
  };

  const cancelLeave = async (id: string) => {
    const { error } = await supabase.from("leave_requests").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: "Cannot cancel this request", variant: "destructive" });
      return;
    }
    toast({ title: "Cancelled", description: "Leave request cancelled" });
    invalidateLeaveSummary();
    fetchLeaves();
  };

  const withdrawLeave = async (id: string) => {
    const { data, error } = await (supabase as any)
      .from("leave_requests")
      .update({ status: "withdrawn" })
      .eq("id", id)
      .eq("status", "approved")
      .select();
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
      return;
    }
    if (!data || data.length === 0) {
      toast({ title: "Could not withdraw", description: "This leave could not be withdrawn. It may no longer be approved or you may not have permission.", variant: "destructive" });
      return;
    }
    toast({ title: "Withdrawn", description: "Approved leave has been withdrawn" });
    invalidateLeaveSummary();
    fetchLeaves();
  };

  const filtered = filter === "all" ? leaves : leaves.filter((l) => l.status === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">My Leaves</h1>
        <p className="text-sm text-muted-foreground mt-1">View and manage your leave requests</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        {["all", "pending", "approved", "rejected", "withdrawn"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
              filter === s ? "bg-primary/10 text-primary" : "bg-muted/50 text-muted-foreground hover:text-foreground"
            }`}
          >
            {s} {s !== "all" && `(${leaves.filter((l) => l.status === s).length})`}
            {s === "all" && `(${leaves.length})`}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="glow-card rounded-xl">
        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No leave requests found.</p>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((req) => (
              <div key={req.id} className="flex items-center justify-between px-4 md:px-6 py-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground capitalize">{leaveTypeLabel(req.leave_type)}</p>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full capitalize ${statusColors[req.status]}`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(req.start_date), "MMM dd")}
                    {req.is_half_day
                      ? ` (${req.half_day_period === "second_half" ? "Second Half" : "First Half"})`
                      : ` – ${format(new Date(req.end_date), "MMM dd, yyyy")}`}
                  </p>
                  {req.reason && <p className="text-xs text-muted-foreground">{req.reason}</p>}
                </div>
                {req.status === "pending" && (
                  <Button variant="ghost" size="sm" onClick={() => cancelLeave(req.id)} className="text-destructive hover:text-destructive">
                    <X className="h-4 w-4 mr-1" /> Cancel
                  </Button>
                )}
                {canWithdrawApprovedLeave(req.status, req.start_date) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (confirm("Withdraw this approved leave? This will restore your balance.")) withdrawLeave(req.id);
                    }}
                    className="text-destructive hover:text-destructive"
                  >
                    <X className="h-4 w-4 mr-1" /> Withdraw
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
