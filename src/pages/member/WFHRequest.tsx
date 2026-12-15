import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Home, Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";

type WFHRequest = {
  id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  created_at: string;
};

export default function WFHRequest() {
  const { user } = useAuth();
  const today = format(new Date(), "yyyy-MM-dd");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState<WFHRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("wfh_requests")
      .select("id, start_date, end_date, reason, created_at")
      .eq("user_id", user.id)
      .order("start_date", { ascending: false })
      .limit(50);
    if (error) {
      toast({ title: "Failed to load", description: error.message, variant: "destructive" });
    } else {
      setRequests(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!startDate || !endDate) {
      toast({ title: "Pick both dates", variant: "destructive" });
      return;
    }
    if (endDate < startDate) {
      toast({ title: "End date must be after start date", variant: "destructive" });
      return;
    }
    const trimmed = reason.trim().slice(0, 500);
    setSubmitting(true);
    const { error } = await supabase.from("wfh_requests").insert({
      user_id: user.id,
      start_date: startDate,
      end_date: endDate,
      reason: trimmed || null,
    });
    setSubmitting(false);
    if (error) {
      toast({ title: "Could not submit", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "WFH request sent 🏠", description: "Admins have been notified." });
    setReason("");
    setStartDate(today);
    setEndDate(today);
    load();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("wfh_requests").delete().eq("id", id);
    if (error) {
      toast({ title: "Could not delete", description: error.message, variant: "destructive" });
      return;
    }
    setRequests((r) => r.filter((x) => x.id !== id));
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-3 sm:space-y-6 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary shrink-0">
          <Home className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Work From Home Request</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Let admins know in advance when you plan to work from home.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3 sm:pb-6">
          <CardTitle className="text-base">New request</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 sm:pt-0">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <div className="space-y-2">
                <Label htmlFor="start">Start date</Label>
                <Input
                  id="start"
                  type="date"
                  value={startDate}
                  min={today}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end">End date</Label>
                <Input
                  id="end"
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reason">Reason (optional)</Label>
              <Textarea
                id="reason"
                placeholder="e.g. Internet installation at home, personal errand nearby, etc."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Submit request
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 sm:pb-6">
          <CardTitle className="text-base">Your recent requests</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 sm:pt-0">
          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No requests yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {requests.map((r) => {
                const range =
                  r.start_date === r.end_date
                    ? format(new Date(r.start_date), "dd MMM yyyy")
                    : `${format(new Date(r.start_date), "dd MMM")} – ${format(new Date(r.end_date), "dd MMM yyyy")}`;
                return (
                  <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{range}</p>
                      {r.reason ? (
                        <p className="mt-1 text-sm text-muted-foreground break-words">{r.reason}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        Sent {format(new Date(r.created_at), "dd MMM yyyy, HH:mm")}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => remove(r.id)}
                      aria-label="Delete request"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
