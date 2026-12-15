import { memo } from "react";
import { format } from "date-fns";
import { ArrowRight, Plane } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface LeaveTicketProps {
  startDate: Date;
  endDate?: Date;
  days: number;
  isHalfDay?: boolean;
  halfDayPeriod?: "first_half" | "second_half";
  leaveTypeName?: string;
  leaveTypeColor?: string;
  userName?: string;
  avatarUrl?: string | null;
}

const notchStyle = {
  background: "hsl(var(--background))",
} as const;

const LeaveTicket = ({
  startDate,
  endDate,
  days,
  isHalfDay,
  halfDayPeriod,
  leaveTypeName,
  leaveTypeColor,
  userName,
  avatarUrl,
}: LeaveTicketProps) => {
  const to = isHalfDay ? startDate : endDate || startDate;
  const accent = leaveTypeColor || "hsl(var(--primary))";
  const initials = (userName || "You")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative">
      <div
        className="relative flex flex-col sm:flex-row overflow-hidden rounded-2xl card-3d-static"
        style={{ ["--leave-accent" as string]: accent }}
      >
        {/* glossy sheen */}
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/10 to-transparent" />

        {/* left stub */}
        <div className="flex-1 min-w-0 p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
          <div
            className="shrink-0 h-12 w-12 sm:h-16 sm:w-16 rounded-2xl flex items-center justify-center tile-3d"
            style={{ background: `linear-gradient(180deg, ${accent}33, ${accent}14)` }}
          >
            <Plane className="h-5 w-5 sm:h-7 sm:w-7 -rotate-45" style={{ color: accent }} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase break-words">
              Leave Ticket{leaveTypeName ? ` · ${leaveTypeName}` : ""}
            </div>
            <div className="mt-2 flex items-center gap-2 sm:gap-4 min-w-0">
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground">From</div>
                <div className="text-[13px] sm:text-base font-display font-bold text-foreground whitespace-nowrap">
                  {format(startDate, "dd MMM yyyy")}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground">To</div>
                <div className="text-[13px] sm:text-base font-display font-bold text-foreground whitespace-nowrap">
                  {format(to, "dd MMM yyyy")}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* perforation - horizontal on mobile, vertical on larger screens */}
        <div className="relative h-0 sm:h-auto sm:w-0 border-t sm:border-t-0 sm:border-l border-dashed border-border/70 mx-4 sm:mx-0 sm:my-4">
          <span className="absolute -left-6 -top-2.5 sm:left-auto sm:-top-6 sm:-left-2.5 h-5 w-5 rounded-full" style={notchStyle} />
          <span className="absolute -right-6 -top-2.5 sm:right-auto sm:-bottom-6 sm:top-auto sm:-left-2.5 h-5 w-5 rounded-full" style={notchStyle} />
        </div>

        {/* right stub */}
        <div className="shrink-0 w-full sm:w-[150px] p-4 sm:p-5 flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2 sm:gap-2">
          <div className="flex items-center gap-2 sm:flex-col sm:gap-2 min-w-0">
            <Avatar className="h-9 w-9 sm:h-12 sm:w-12 ring-2 ring-border shadow-[0_3px_0_0_hsl(var(--surface-shadow)),0_8px_18px_-8px_hsl(var(--surface-shadow))]">
              <AvatarImage src={avatarUrl || undefined} alt={userName || "You"} />
              <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
            </Avatar>
            <div className="text-[10px] text-muted-foreground text-center truncate max-w-[120px] sm:max-w-full sm:w-full">
              {userName || "You"}
            </div>
          </div>
          <div className="flex flex-col items-end sm:items-center shrink-0">
            <div
              className="text-sm sm:text-base font-display font-extrabold leading-none whitespace-nowrap"
              style={{ color: accent }}
            >
              {days} {days === 1 ? "DAY" : "DAYS"}
            </div>
            {isHalfDay && (
              <div className="mt-1 text-[9px] uppercase tracking-wide text-muted-foreground">
                {halfDayPeriod === "second_half" ? "2nd half" : "1st half"}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(LeaveTicket);
