import { format } from "date-fns";
import { Cake, CalendarDays, Home, RefreshCw, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { leaveTypeLabel } from "@/lib/leaveLabel";
import type { TeamDayPulseData, TeamPulsePerson } from "@/lib/teamDayPulse";

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

function PersonAvatar({ person }: { person: TeamPulsePerson }) {
  return (
    <Avatar className="h-9 w-9 shrink-0 border border-border/60">
      <AvatarImage src={person.avatar_url} alt={person.name} />
      <AvatarFallback className="bg-muted text-[11px] font-semibold text-foreground">
        {initials(person.name)}
      </AvatarFallback>
    </Avatar>
  );
}

export default function TeamDayPulse({
  data,
  loading,
  error,
  onRetry,
  today = new Date(),
}: {
  data: TeamDayPulseData;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  today?: Date;
}) {
  return (
    <section aria-labelledby="team-pulse-heading" className="glow-card rounded-2xl p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 id="team-pulse-heading" className="font-display text-base font-bold text-foreground sm:text-lg">
              Today&apos;s Team Pulse
            </h2>
            <p className="text-xs text-muted-foreground">{format(today, "EEEE, MMM d")}</p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Loading today's team information">
          {[0, 1].map((item) => (
            <div key={item} className="space-y-3 rounded-xl border border-border/50 p-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">Today&apos;s team information could not be loaded.</p>
          <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {data.birthdays.length > 0 && (
            <div className="rounded-xl border border-primary/25 bg-primary/10 p-4">
              <div className="mb-3 flex items-center gap-2 text-primary">
                <Cake className="h-4 w-4" />
                <p className="text-xs font-semibold uppercase tracking-wider">
                  {data.birthdays.length === 1 ? "Birthday today" : "Birthdays today"}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {data.birthdays.map((person) => (
                  <div key={person.id} className="flex min-w-0 items-center gap-2.5 rounded-lg bg-background/40 px-3 py-2">
                    <PersonAvatar person={person} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{person.name}</p>
                      <p className="text-xs text-muted-foreground">Wish them a wonderful day</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-border/60 bg-card/60 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-warning" />
                  <h3 className="text-sm font-semibold text-foreground">On Leave Today</h3>
                </div>
                <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning">
                  {data.onLeave.length}
                </span>
              </div>
              {data.onLeave.length === 0 ? (
                <p className="py-3 text-sm text-muted-foreground">No approved leave today.</p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {data.onLeave.map((person) => (
                    <div key={person.id} className="flex items-center gap-3 rounded-lg bg-muted/35 p-2.5">
                      <PersonAvatar person={person} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{person.name}</p>
                        <p className="truncate text-xs capitalize text-muted-foreground">
                          {leaveTypeLabel(person.leave_type)}
                          {person.isHalf ? ` · ${person.halfDayPeriod === "second_half" ? "2nd" : "1st"} half` : ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Home className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold text-foreground">Working From Home</h3>
                </div>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                  {data.wfh.length}
                </span>
              </div>
              {data.wfh.length === 0 ? (
                <p className="py-3 text-sm text-muted-foreground">No WFH clock-ins today.</p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {data.wfh.map((person) => (
                    <div key={person.id} className="flex items-center gap-3 rounded-lg bg-muted/35 p-2.5">
                      <PersonAvatar person={person} />
                      <p className="truncate text-sm font-medium text-foreground">{person.name}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
