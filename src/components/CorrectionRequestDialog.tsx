import { useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export type CorrectionType = "clock_in" | "clock_out";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  record: { id: string; clock_in: string; clock_out: string | null } | null;
  onSubmitted: () => void;
}

export default function CorrectionRequestDialog({ open, onOpenChange, userId, record, onSubmitted }: Props) {
  const { toast } = useToast();
  const [type, setType] = useState<CorrectionType>("clock_in");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => { setType("clock_in"); setTime(""); setReason(""); };

  const submit = async () => {
    if (!record) return;
    if (!time) return toast({ title: "Please pick the correct time", variant: "destructive" });
    if (reason.trim().length < 3) return toast({ title: "Please add a reason", variant: "destructive" });
    setSaving(true);
    const { error } = await supabase.from("attendance_correction_requests" as any).insert({
      user_id: userId,
      attendance_id: record.id,
      attendance_date: format(new Date(record.clock_in), "yyyy-MM-dd"),
      correction_type: type,
      proposed_time: time,
      reason: reason.trim(),
    });
    setSaving(false);
    if (error) {
      const dup = error.code === "23505";
      return toast({
        title: dup ? "Request already sent" : "Couldn't send request",
        description: dup ? "You already have a pending request of this type for this date." : "Please try again shortly.",
        variant: "destructive",
      });
    }
    toast({ title: "Correction request sent", description: "Admin has been notified." });
    reset();
    onOpenChange(false);
    onSubmitted();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Request attendance correction</DialogTitle>
          {record && (
            <DialogDescription>
              {format(new Date(record.clock_in), "EEEE, MMM dd yyyy")}. In: {format(new Date(record.clock_in), "hh:mm a")}
              {record.clock_out ? `, Out: ${format(new Date(record.clock_out), "hh:mm a")}` : ", no clock out"}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["clock_in", "clock_out"] as CorrectionType[]).map((t) => (
              <Button key={t} type="button" variant={type === t ? "default" : "outline"} onClick={() => setType(t)}>
                {t === "clock_in" ? "Login correction" : "Logout correction"}
              </Button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="corr-time">Correct {type === "clock_in" ? "login" : "logout"} time</Label>
            <Input id="corr-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="corr-reason">Reason</Label>
            <Textarea id="corr-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example, forgot to clock out after the client meeting" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? "Sending..." : "Send request"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
