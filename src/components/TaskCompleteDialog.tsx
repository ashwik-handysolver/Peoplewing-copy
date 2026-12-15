import { useEffect, useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FocusTask } from "@/lib/focusTasks";
import { fmtHours } from "@/lib/focusTasks";

interface Props {
  task: FocusTask | null;
  goalTitle?: string | null;
  onClose: () => void;
  onConfirm: (actualHours: number | null) => Promise<void> | void;
}

export default function TaskCompleteDialog({ task, goalTitle, onClose, onConfirm }: Props) {
  const [hours, setHours] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (task) setHours(task.estimated_hours != null ? String(task.estimated_hours) : "");
  }, [task]);

  const submit = async () => {
    setSaving(true);
    const n = hours.trim() === "" ? null : Number(hours);
    await onConfirm(n != null && !Number.isNaN(n) ? n : null);
    setSaving(false);
  };

  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Wrap up this task</DialogTitle>
          <DialogDescription className="break-words">
            {task?.title}
            {goalTitle ? ` · ${goalTitle}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="actual-hours">Actual hours consumed</Label>
          <Input
            id="actual-hours"
            type="number"
            min={0}
            step={0.5}
            inputMode="decimal"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder="e.g. 3.5"
            autoFocus
          />
          <p className="text-xs text-muted-foreground">
            {task?.estimated_hours != null
              ? `Estimated ${fmtHours(task.estimated_hours)}.`
              : "No estimate was set."}
            {task?.goal_id ? " These hours are added to the linked goal." : ""}
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Mark complete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
