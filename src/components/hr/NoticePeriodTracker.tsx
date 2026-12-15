import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  formatNoticeDate,
  getNoticePeriodMetrics,
  type NoticePeriodProfile,
} from "@/lib/noticePeriod";
import { CalendarDays, Clock3, LogOut, Pencil } from "lucide-react";

export interface NoticePeriodMember extends NoticePeriodProfile {
  id: string;
  full_name: string;
  designation: string | null;
}

interface NoticePeriodTrackerProps {
  members: NoticePeriodMember[];
  onEdit: (member: NoticePeriodMember) => void;
  onCompleteExit: (member: NoticePeriodMember) => void;
}

function countdownLabel(daysLeft: number): string {
  if (daysLeft < 0) return `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? "day" : "days"} overdue`;
  if (daysLeft === 0) return "Last day today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
}

function countdownTone(daysLeft: number): string {
  if (daysLeft < 7) return "bg-destructive/10 text-destructive border-destructive/20";
  if (daysLeft <= 15) return "bg-warning/10 text-warning border-warning/20";
  return "bg-success/10 text-success border-success/20";
}

export default function NoticePeriodTracker({ members, onEdit, onCompleteExit }: NoticePeriodTrackerProps) {
  if (members.length === 0) {
    return (
      <div className="glow-card rounded-xl px-6 py-12 text-center">
        <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
        <h2 className="mt-3 text-sm font-semibold text-foreground">No active notice periods</h2>
        <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
          Open a member in the Members tab and switch on Serving Notice to start tracking.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {members.map((member) => {
        const resignationDate = member.resignation_date!;
        const lastWorkingDay = member.last_working_day!;
        const metrics = getNoticePeriodMetrics(resignationDate, lastWorkingDay);

        return (
          <article key={member.id} className="glow-card rounded-xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                  {(member.full_name || "?").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-foreground">{member.full_name}</h2>
                  <p className="truncate text-xs text-muted-foreground">{member.designation || "Team member"}</p>
                </div>
              </div>
              <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${countdownTone(metrics.daysLeft)}`}>
                <Clock3 className="mr-1 inline h-3 w-3" />
                {countdownLabel(metrics.daysLeft)}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-muted/20 p-3">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Resigned</p>
                <p className="mt-1 text-xs font-medium text-foreground">{formatNoticeDate(resignationDate)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Notice</p>
                <p className="mt-1 text-xs font-medium text-foreground">{member.notice_period_days || metrics.totalDays} days</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Last day</p>
                <p className="mt-1 text-xs font-medium text-foreground">{formatNoticeDate(lastWorkingDay)}</p>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">Notice served</span>
                <span className="font-medium text-foreground">{`${metrics.progress}%`}</span>
              </div>
              <Progress value={metrics.progress} className="h-2" />
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-4">
              <p className="min-w-0 truncate text-xs text-muted-foreground">
                {member.exit_reason || "No exit reason recorded"}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => onEdit(member)} className="h-8 px-2 text-xs">
                  <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => onCompleteExit(member)} className="h-8 px-2 text-xs text-destructive hover:text-destructive">
                  <LogOut className="mr-1 h-3.5 w-3.5" /> Complete Exit
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
