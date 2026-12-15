import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameMonth,
  isSameDay, addMonths, subMonths, parseISO, isAfter, isBefore
} from "date-fns";
import {
  CalendarIcon, Plus, Video, MapPin, Users, Clock, Bell, ChevronLeft, ChevronRight, Trash2, Link as LinkIcon, MessageCircle, CalendarSync, Loader2, Unlink
} from "lucide-react";
import {
  connectGoogleCalendar, disconnectGoogleCalendar,
  getGoogleCalendarConnected, syncEventToGoogleCalendar,
} from "@/lib/googleCalendar";

interface EventRow {
  id: string;
  created_by: string;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  location_type: "virtual" | "f2f";
  meeting_link: string | null;
  venue: string | null;
  visibility: "everyone" | "specific";
  reminder_minutes: number;
}

interface Profile { id: string; full_name: string | null; avatar_url: string | null; email: string | null; }

export default function Events() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [inviteesByEvent, setInviteesByEvent] = useState<Record<string, string[]>>({});
  const [month, setMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date());
  const [openCreate, setOpenCreate] = useState(false);
  const [loading, setLoading] = useState(true);

  // form
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [time, setTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [locType, setLocType] = useState<"virtual" | "f2f">("virtual");
  const [meetingLink, setMeetingLink] = useState("");
  const [venue, setVenue] = useState("");
  const [visibility, setVisibility] = useState<"everyone" | "specific">("specific");
  const [invitees, setInvitees] = useState<string[]>([]);
  const [reminder, setReminder] = useState("10");
  const [saving, setSaving] = useState(false);
  const [gcalConnected, setGcalConnected] = useState(false);
  const [gcalBusy, setGcalBusy] = useState(false);

  useEffect(() => {
    getGoogleCalendarConnected().then(setGcalConnected);
  }, []);

  const onConnectGoogle = async () => {
    setGcalBusy(true);
    try {
      await connectGoogleCalendar();
      setGcalConnected(true);
      toast({ title: "Connected to Google Calendar 🎉", description: "Events you create will now appear in your Google Calendar." });
    } catch (err) {
      toast({ title: "Couldn't connect", description: (err as Error)?.message, variant: "destructive" });
    } finally {
      setGcalBusy(false);
    }
  };

  const onDisconnectGoogle = async () => {
    setGcalBusy(true);
    try {
      await disconnectGoogleCalendar();
      setGcalConnected(false);
      toast({ title: "Google Calendar disconnected" });
    } finally {
      setGcalBusy(false);
    }
  };

  const load = async () => {
    setLoading(true);
    const [{ data: evs }, { data: prof }, { data: inv }] = await Promise.all([
      supabase.from("events").select("*").order("start_at", { ascending: true }),
      supabase.from("profiles").select("id, full_name, avatar_url, email").eq("is_active", true).order("full_name"),
      supabase.from("event_invitees").select("event_id, user_id"),
    ]);
    setEvents((evs as EventRow[]) || []);
    setProfiles((prof as Profile[]) || []);
    const map: Record<string, string[]> = {};
    (inv || []).forEach((r: any) => {
      (map[r.event_id] ||= []).push(r.user_id);
    });
    setInviteesByEvent(map);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setTitle(""); setDesc(""); setDate(new Date()); setTime("10:00"); setEndTime("11:00");
    setLocType("virtual"); setMeetingLink(""); setVenue("");
    setVisibility("specific"); setInvitees([]); setReminder("10");
  };

  const create = async () => {
    if (!user || !title.trim() || !date) {
      toast({ title: "Missing details", description: "Add a title and date", variant: "destructive" });
      return;
    }
    if (visibility === "specific" && invitees.length === 0) {
      toast({ title: "Select at least one invitee", variant: "destructive" }); return;
    }

    setSaving(true);
    const [h, m] = time.split(":").map(Number);
    const start = new Date(date); start.setHours(h, m, 0, 0);
    let end: Date | null = null;
    if (endTime) {
      const [eh, em] = endTime.split(":").map(Number);
      end = new Date(date); end.setHours(eh, em, 0, 0);
    }

    const { data: created, error } = await supabase.from("events").insert({
      created_by: user.id,
      title: title.trim(),
      description: desc.trim() || null,
      start_at: start.toISOString(),
      end_at: end ? end.toISOString() : null,
      location_type: locType,
      meeting_link: locType === "virtual" ? meetingLink.trim() || null : null,
      venue: locType === "f2f" ? venue.trim() || null : null,
      visibility,
      reminder_minutes: Number(reminder) || 10,
    }).select().single();

    if (error || !created) {
      setSaving(false);
      toast({ title: "Couldn't create event", description: error?.message, variant: "destructive" });
      return;
    }

    if (visibility === "specific" && invitees.length) {
      const rows = invitees.map((uid) => ({ event_id: created.id, user_id: uid }));
      const { error: e2 } = await supabase.from("event_invitees").insert(rows);
      if (e2) {
        toast({ title: "Event created, invitees failed", description: e2.message, variant: "destructive" });
      }
    }

    toast({ title: "Event scheduled 🎉", description: format(start, "PPP p") });

    if (gcalConnected) {
      const result = await syncEventToGoogleCalendar({
        title: title.trim(),
        description: desc.trim() || null,
        start_at: start.toISOString(),
        end_at: end ? end.toISOString() : null,
        location_type: locType,
        meeting_link: locType === "virtual" ? meetingLink.trim() || null : null,
        venue: locType === "f2f" ? venue.trim() || null : null,
        reminder_minutes: Number(reminder) || 10,
        invitee_emails: visibility === "specific"
          ? invitees.map((uid) => profiles.find((p) => p.id === uid)?.email).filter((e): e is string => !!e)
          : [],
      });
      if (result.synced) {
        toast({ title: "Added to your Google Calendar ✅" });
      } else {
        const reason = result.reason;
        if (reason === "reconnect_required") {
          setGcalConnected(false);
          toast({ title: "Google Calendar needs reconnecting", description: "Your Google access expired — connect again to keep syncing.", variant: "destructive" });
        } else if (reason === "failed") {
          toast({ title: "Couldn't add to Google Calendar", description: result.message ? `The event is saved in PeopleWing. ${result.message}` : "The event is saved here; only the Google sync failed.", variant: "destructive" });
        }
      }
    }

    setSaving(false);
    setOpenCreate(false);
    resetForm();
    load();
  };

  const removeEvent = async (id: string) => {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Event removed" });
      load();
    }
  };

  const eventsByDay = useMemo(() => {
    const map: Record<string, EventRow[]> = {};
    events.forEach((e) => {
      const k = format(parseISO(e.start_at), "yyyy-MM-dd");
      (map[k] ||= []).push(e);
    });
    return map;
  }, [events]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(month));
    const end = endOfWeek(endOfMonth(month));
    const days: Date[] = [];
    let d = start;
    while (d <= end) { days.push(d); d = addDays(d, 1); }
    return days;
  }, [month]);

  const selectedEvents = useMemo(() => {
    if (!selectedDay) return [];
    return eventsByDay[format(selectedDay, "yyyy-MM-dd")] || [];
  }, [selectedDay, eventsByDay]);

  const upcoming = useMemo(
    () => events.filter((e) => isAfter(parseISO(e.start_at), new Date())).slice(0, 5),
    [events]
  );

  const nameOf = (id: string) => profiles.find((p) => p.id === id)?.full_name || "Someone";

  return (
    <div className="mx-auto w-full max-w-7xl overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-3xl font-semibold tracking-tight">Events & Planner</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">Plan events, invite your team, and get reminded when it matters.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {gcalConnected ? (
            <Button variant="outline" className="gap-2 w-full sm:w-auto" onClick={onDisconnectGoogle} disabled={gcalBusy}>
              {gcalBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlink className="h-4 w-4" />}
              Google Calendar linked
            </Button>
          ) : (
            <Button variant="outline" className="gap-2 w-full sm:w-auto" onClick={onConnectGoogle} disabled={gcalBusy}>
              {gcalBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarSync className="h-4 w-4" />}
              Connect Google Calendar
            </Button>
          )}
        <Dialog open={openCreate} onOpenChange={(o) => { setOpenCreate(o); if (!o) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="gap-2 w-full sm:w-auto"><Plus className="h-4 w-4" /> New Event</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Create Event</DialogTitle></DialogHeader>
            <div className="space-y-4">

              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Team standup" />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="What's this about?" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label>Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start font-normal">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date ? format(date, "PP") : "Pick"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={date} onSelect={setDate} className={cn("p-3 pointer-events-auto")} />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-1.5">
                  <Label>Start</Label>
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>End</Label>
                  <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Mode</Label>
                <RadioGroup value={locType} onValueChange={(v: any) => setLocType(v)} className="grid grid-cols-2 gap-2">
                  <Label className={cn("flex items-center gap-2 rounded-lg border p-3 cursor-pointer", locType === "virtual" && "border-primary bg-primary/5")}>
                    <RadioGroupItem value="virtual" /> <Video className="h-4 w-4" /> Virtual
                  </Label>
                  <Label className={cn("flex items-center gap-2 rounded-lg border p-3 cursor-pointer", locType === "f2f" && "border-primary bg-primary/5")}>
                    <RadioGroupItem value="f2f" /> <MapPin className="h-4 w-4" /> In-person
                  </Label>
                </RadioGroup>
                {locType === "virtual" ? (
                  <Input value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="Meeting link (optional)" />
                ) : (
                  <Input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Venue or address (optional)" />
                )}
              </div>

              <div className="space-y-2">
                <Label>Visible to</Label>
                <RadioGroup value={visibility} onValueChange={(v: any) => setVisibility(v)} className="grid grid-cols-2 gap-2">
                  <Label className={cn("flex items-center gap-2 rounded-lg border p-3 cursor-pointer", visibility === "everyone" && "border-primary bg-primary/5")}>
                    <RadioGroupItem value="everyone" /> Everyone
                  </Label>
                  <Label className={cn("flex items-center gap-2 rounded-lg border p-3 cursor-pointer", visibility === "specific" && "border-primary bg-primary/5")}>
                    <RadioGroupItem value="specific" /> Specific people
                  </Label>
                </RadioGroup>
                {visibility === "specific" && (
                  <ScrollArea className="h-44 rounded-lg border p-2">
                    <div className="space-y-1">
                      {profiles.filter((p) => p.id !== user?.id).map((p) => (
                        <label key={p.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50 cursor-pointer">
                          <Checkbox
                            checked={invitees.includes(p.id)}
                            onCheckedChange={(c) => setInvitees((prev) => c ? [...prev, p.id] : prev.filter((x) => x !== p.id))}
                          />
                          <span className="text-sm">{p.full_name || "Unnamed"}</span>
                        </label>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-2"><Bell className="h-4 w-4" /> Reminder</Label>
                <Select value={reminder} onValueChange={setReminder}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5 minutes before</SelectItem>
                    <SelectItem value="10">10 minutes before</SelectItem>
                    <SelectItem value="15">15 minutes before</SelectItem>
                    <SelectItem value="30">30 minutes before</SelectItem>
                    <SelectItem value="60">1 hour before</SelectItem>
                    <SelectItem value="1440">1 day before</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
              <Button onClick={create} disabled={saving}>{saving ? "Saving..." : "Schedule Event"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="mt-4 sm:mt-6 grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Calendar */}
        <Card className="min-w-0 p-2 sm:p-5">

          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h2 className="text-base sm:text-lg font-semibold">{format(month, "MMM yyyy")}</h2>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => setMonth(subMonths(month, 1))}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => { setMonth(new Date()); setSelectedDay(new Date()); }}><CalendarIcon className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-[10px] sm:text-xs text-muted-foreground mb-1 sm:mb-2">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i} className="text-center font-medium py-1"><span className="sm:hidden">{d}</span><span className="hidden sm:inline">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][i]}</span></div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {monthDays.map((d) => {
              const key = format(d, "yyyy-MM-dd");
              const dayEvents = eventsByDay[key] || [];
              const inMonth = isSameMonth(d, month);
              const selected = selectedDay && isSameDay(d, selectedDay);
              const isToday = isSameDay(d, new Date());
              return (
                <button
                  key={key}
                  onClick={() => setSelectedDay(d)}
                  className={cn(
                    "min-w-0 min-h-[44px] sm:min-h-[88px] rounded-md sm:rounded-lg border p-1 sm:p-1.5 text-left transition-all relative overflow-hidden",
                    "hover:border-primary/50 hover:bg-primary/5",
                    !inMonth && "opacity-40",
                    selected && "border-primary bg-primary/10 ring-1 ring-primary/40",
                    !selected && isToday && "border-primary/60"
                  )}
                >
                  <div className={cn("text-[11px] sm:text-xs font-medium mb-0.5 sm:mb-1", isToday && "text-primary")}>{format(d, "d")}</div>
                  {/* Mobile: dots */}
                  <div className="sm:hidden flex gap-0.5 justify-center absolute bottom-1 left-0 right-0">
                    {dayEvents.slice(0, 3).map((e) => (
                      <span key={e.id} className="h-1 w-1 rounded-full bg-primary" />
                    ))}
                  </div>
                  {/* Desktop: event pills */}
                  <div className="hidden sm:block space-y-0.5">
                    {dayEvents.slice(0, 2).map((e) => (
                      <div key={e.id} className="truncate rounded bg-primary/15 text-primary px-1 py-0.5 text-[10px] font-medium">
                        {format(parseISO(e.start_at), "h:mm a")} {e.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>


        {/* Side panel */}
        <div className="min-w-0 space-y-4">
          <Card className="min-w-0 p-4">

            <h3 className="font-semibold mb-3">
              {selectedDay ? format(selectedDay, "EEEE, MMM d") : "Pick a day"}
            </h3>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : selectedEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No events. Create one to fill this day.</p>
            ) : (
              <div className="space-y-2">
                {selectedEvents.map((e) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    isMine={e.created_by === user?.id}
                    creator={nameOf(e.created_by)}
                    inviteeCount={inviteesByEvent[e.id]?.length || 0}
                    onDelete={() => removeEvent(e.id)}
                  />
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="font-semibold mb-3 flex items-center gap-2"><Clock className="h-4 w-4" /> Upcoming</h3>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing scheduled ahead.</p>
            ) : (
              <div className="space-y-2">
                {upcoming.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => { setMonth(parseISO(e.start_at)); setSelectedDay(parseISO(e.start_at)); }}
                    className="w-full text-left rounded-lg border p-2.5 hover:border-primary/50 hover:bg-primary/5 transition"
                  >
                    <div className="text-sm font-medium truncate">{e.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {format(parseISO(e.start_at), "EEE, MMM d · h:mm a")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export function gcalTemplateLink(event: EventRow) {
  const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = parseISO(event.start_at);
  const end = event.end_at ? parseISO(event.end_at) : new Date(start.getTime() + 60 * 60 * 1000);
  // Lean URL: the WhatsApp message already shows the full description,
  // so the calendar link only carries title, times and the join/venue data.
  const details = event.location_type === "virtual" ? event.meeting_link : undefined;
  const location = event.location_type === "f2f" ? event.venue : undefined;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${utc(start)}/${utc(end)}`,
  });
  if (details) params.set("details", details);
  if (location) params.set("location", location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function buildWhatsAppMessage(event: EventRow) {
  const start = parseISO(event.start_at);
  const lines: string[] = [];
  lines.push(`*${event.title}*`);
  if (event.description) lines.push(event.description);
  lines.push("");
  lines.push(`🗓 ${format(start, "EEEE, MMM d, yyyy")}`);
  lines.push(
    `⏰ ${format(start, "h:mm a")}${event.end_at ? ` - ${format(parseISO(event.end_at), "h:mm a")}` : ""}`
  );
  if (event.location_type === "virtual" && event.meeting_link) {
    lines.push(`💻 Join here: ${event.meeting_link}`);
  }
  if (event.location_type === "f2f" && event.venue) {
    lines.push(`📍 ${event.venue}`);
  }
  lines.push("");
  lines.push(`📅 Add to Google Calendar: ${gcalTemplateLink(event)}`);
  lines.push("");
  lines.push("Looking forward to seeing you there.");
  lines.push("");
  lines.push("Scheduled with PeopleWing");
  lines.push("HR OS for Modern Teams");
  return lines.join("\n");
}

function EventCard({
  event, isMine, creator, inviteeCount, onDelete,
}: {
  event: EventRow; isMine: boolean; creator: string; inviteeCount: number; onDelete: () => void;
}) {
  const shareOnWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(buildWhatsAppMessage(event))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="rounded-xl border p-3 space-y-2 bg-card">

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium truncate">{event.title}</div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {format(parseISO(event.start_at), "h:mm a")}
            {event.end_at && ` – ${format(parseISO(event.end_at), "h:mm a")}`}
          </div>
        </div>
        <Badge variant="secondary" className="shrink-0 gap-1">
          {event.location_type === "virtual" ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
          {event.location_type === "virtual" ? "Virtual" : "In-person"}
        </Badge>
      </div>
      {event.description && <p className="text-sm text-muted-foreground">{event.description}</p>}
      {event.location_type === "virtual" && event.meeting_link && (
        <a href={event.meeting_link} target="_blank" rel="noreferrer"
          className="flex items-center gap-1.5 text-xs text-primary hover:underline break-all">
          <LinkIcon className="h-3 w-3 shrink-0" /> {event.meeting_link}
        </a>
      )}
      {event.location_type === "f2f" && event.venue && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3" /> {event.venue}
        </div>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
        <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {event.visibility === "everyone" ? "Everyone" : `${inviteeCount} invited`}</span>
        <span className="flex items-center gap-1"><Bell className="h-3 w-3" /> {event.reminder_minutes}m</span>
      </div>
      <div className="text-[11px] text-muted-foreground">By {creator}</div>
      <div className="flex items-center gap-2 pt-1">
        <Button variant="outline" size="sm" className="flex-1" onClick={shareOnWhatsApp}>
          <MessageCircle className="h-3.5 w-3.5 mr-1" /> Share on WhatsApp
        </Button>
        {isMine && (
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

    </div>
  );
}
