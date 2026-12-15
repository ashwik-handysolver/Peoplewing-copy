import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Check, X, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface Req {
  id: string;
  user_id: string;
  attendance_date: string;
  correction_type: "clock_in" | "clock_out";
  proposed_time: string;
  reason: string;
  created_at: string;
}

function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const d = new Date(); d.setHours(h, m, 0, 0);
  return format(d, "hh:mm a");
}

export default function CorrectionRequestsAdmin() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Req[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(false);
    const { data, error } = await supabase
      .from("attendance_correction_requests" as any)
      .select("id,user_id,attendance_date,correction_type,proposed_time,reason,created_at")
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) { setError(true); setLoading(false); return; }
    const list = (data as unknown as Req[]) || [];
    setRows(list);
    const ids = [...new Set(list.map((r) => r.user_id))];
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,full_name").in("id", ids);
      setNames(Object.fromEntries((profs || []).map((p) => [p.id, p.full_name])));
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const resolve = async (r: Req, approved: boolean) => {
    setBusy(r.id);
    const { error } = await supabase.rpc("resolve_attendance_correction" as any, { _id: r.id, _approved: approved });
    setBusy(null);
    if (error) return toast({ title: "Couldn't update request", description: "Please try again.", variant: "destructive" });
    setRows((prev) => prev.filter((x) => x.id !== r.id));
    toast({ title: approved ? "Member notified: corrected" : "Member notified: declined" });
  };

  if (loading) return <div className="glow-card rounded-xl p-6 text-sm text-muted-foreground">Loading requests...</div>;
  if (error) return (
    <div className="glow-card rounded-xl p-6 text-sm text-muted-foreground flex items-center justify-between">
      Couldn't load correction requests.
      <Button size="sm" variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-1" />Retry</Button>
    </div>
  );

  return (
    <div className="glow-card rounded-xl overflow-hidden">
      {rows.length === 0 ? (
        <p className="p-6 text-sm text-muted-foreground">No pending correction requests.</p>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.id} className="flex items-start sm:items-center justify-between gap-3 px-4 md:px-6 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {names[r.user_id] || "Member"}
                  <span className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary align-middle">
                    {r.correction_type === "clock_in" ? "Login correction" : "Logout correction"}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {format(new Date(r.attendance_date + "T00:00:00"), "EEE, MMM dd yyyy")}. Requested time: <span className="text-foreground font-medium">{fmtTime(r.proposed_time)}</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1 break-words">Reason: {r.reason}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="icon" variant="outline" aria-label="Mark corrected" disabled={busy === r.id}
                  className="text-success hover:text-success" onClick={() => resolve(r, true)}>
                  <Check className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="outline" aria-label="Decline request" disabled={busy === r.id}
                  className="text-destructive hover:text-destructive" onClick={() => resolve(r, false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
