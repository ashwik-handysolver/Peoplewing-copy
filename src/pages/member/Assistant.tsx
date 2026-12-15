import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  discardWavRecording,
  startWavRecording,
  stopWavRecording,
  type WavRecording,
} from "@/lib/wavRecorder";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  RefreshCcw,
  Database,
  CalendarDays,
  Target,
  Clock,
  PartyPopper,
  Copy,
  Check,
  Send,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Loader2,
  MapPin,
  Video,
  Users,
  Bell,
  Volume2,
  VolumeX,
  Square,
} from "lucide-react";
import { speak, speechSupported, stopSpeaking } from "@/lib/speechSynthesis";
import wingmanMark from "@/assets/wingman-ai.png";
import { WingmanVoiceControl } from "@/components/WingmanVoiceControl";
import { invalidateLeaveSummary } from "@/lib/dashboardData";

const STORAGE_KEY = "peoplewing-member-wingman-chat";
const SUBMITTED_KEY = "peoplewing-member-wingman-submitted";

function loadMessages(): UIMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as UIMessage[]) : [];
  } catch {
    return [];
  }
}

function loadSubmitted(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SUBMITTED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const SUGGESTIONS = [
  {
    icon: TrendingUp,
    label: "Improve my performance",
    prompt:
      "Look at my latest report card and coach me: where am I strongest, where am I weakest, and what should I do next quarter to score better?",
  },
  { icon: CalendarDays, label: "My leave balance", prompt: "How many leaves do I have left in each category?" },
  { icon: Send, label: "Apply for leave", prompt: "I want to apply for leave next Monday." },
  { icon: Clock, label: "My attendance", prompt: "How was my attendance in the last 30 days? Any late arrivals?" },
  { icon: Target, label: "My goals", prompt: "What goals and tasks are still open for me, and what is due soon?" },
  { icon: PartyPopper, label: "Upcoming holidays", prompt: "Which company holidays are coming up next?" },
  { icon: CalendarDays, label: "Create an event", prompt: "Help me quickly create a new event." },
];

const HISTORY_LIMIT = 8;

/** Keep the last few messages; strip bulky data-lookup results from all but the latest reply. Drafts stay. */
export function compactHistory(all: UIMessage[]): UIMessage[] {
  const recent = all.slice(-HISTORY_LIMIT);
  let lastAssistant = -1;
  recent.forEach((m, i) => { if (m.role === "assistant") lastAssistant = i; });
  return recent.map((m, i) => {
    if (m.role !== "assistant" || i === lastAssistant) return m;
    const parts = m.parts.filter((p: any) => !p.type?.startsWith("tool-") || p.type.startsWith("tool-draft_"));
    return { ...m, parts: parts.length ? parts : [{ type: "text", text: "(answered)" }] } as UIMessage;
  });
}

const pretty = (d?: string | null) => {
  if (!d) return "";
  try {
    return format(new Date(`${String(d).slice(0, 10)}T00:00:00`), "d MMM yyyy");
  } catch {
    return String(d);
  }
};

export default function Assistant() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [token, setToken] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceReplies, setVoiceReplies] = useState<boolean>(() => {
    try { return window.localStorage.getItem("peoplewing-wingman-voice-replies") === "1"; } catch { return false; }
  });
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const canSpeak = useMemo(() => speechSupported(), []);
  const speakNextRef = useRef(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<string[]>(loadSubmitted);
  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "transcribing">("idle");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recordingRef = useRef<WavRecording | null>(null);
  const initialMessages = useMemo(loadMessages, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/member-assistant`,
        headers: () => ({ Authorization: `Bearer ${token ?? ""}` }),
        // Send only recent turns; older data lookups are trimmed so they aren't re-processed every message.
        prepareSendMessagesRequest: ({ messages: all, body }) => ({
          body: { ...(body ?? {}), messages: compactHistory(all) },
        }),
      }),
    [token],
  );

  const { messages, sendMessage, status, stop, setMessages, error } = useChat({
    id: "member-wingman",
    messages: initialMessages,
    transport,
    onError: (err) => toast.error(err.message || "Something went wrong talking to Wingman."),
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* quota — ignore */
    }
  }, [messages]);

  const busy = status === "submitted" || status === "streaming";

  const textOf = (m: UIMessage) => m.parts.map((p: any) => (p.type === "text" ? p.text : "")).join("");

  const playMessage = (id: string, text: string) => {
    if (speakingId === id) { stopSpeaking(); setSpeakingId(null); return; }
    if (speak(text, () => setSpeakingId((cur) => (cur === id ? null : cur)))) setSpeakingId(id);
  };

  const toggleVoiceReplies = () => {
    setVoiceReplies((on) => {
      const next = !on;
      try { window.localStorage.setItem("peoplewing-wingman-voice-replies", next ? "1" : "0"); } catch { /* ignore */ }
      if (!next) { stopSpeaking(); setSpeakingId(null); }
      return next;
    });
  };

  // Auto-speak the finished reply when voice replies are on.
  const prevStatus = useRef(status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = status;
    if (status !== "ready" || (was !== "streaming" && was !== "submitted")) return;
    const shouldSpeak = voiceReplies || speakNextRef.current;
    speakNextRef.current = false;
    if (!shouldSpeak || !canSpeak) return;
    const last = messages[messages.length - 1];
    if (last?.role !== "assistant") return;
    const text = textOf(last);
    if (text && speak(text, () => setSpeakingId((cur) => (cur === last.id ? null : cur)))) setSpeakingId(last.id);
  }, [status, messages, voiceReplies, canSpeak]);

  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (!busy) textareaRef.current?.focus();
  }, [busy]);

  useEffect(() => () => {
    if (recordingRef.current) discardWavRecording(recordingRef.current);
  }, []);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    stopSpeaking(); setSpeakingId(null);
    setInput("");
    void sendMessage({ text: value });
  };

  const startVoiceInput = async () => {
    if (busy || voiceState !== "idle") return;
    stopSpeaking(); setSpeakingId(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Voice input is not supported by this browser.");
      return;
    }
    try {
      recordingRef.current = await startWavRecording();
      setVoiceState("recording");
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      toast.error(denied ? "Microphone access is needed to record." : "Could not start the microphone.");
    }
  };

  const stopVoiceInput = async () => {
    const recording = recordingRef.current;
    if (!recording || voiceState !== "recording") return;
    recordingRef.current = null;
    setVoiceState("transcribing");
    try {
      const audio = await stopWavRecording(recording);
      if (audio.size < 2048) {
        toast.error("That recording was empty — please try again.");
        return;
      }
      const form = new FormData();
      form.append("audio", audio, "recording.wav");
      const { data, error: transcriptionError } = await supabase.functions.invoke("transcribe-audio", { body: form });
      if (transcriptionError) {
        let message = transcriptionError.message;
        const context = (transcriptionError as any)?.context;
        if (context?.json) {
          const details = await context.json().catch(() => null);
          message = details?.error || message;
        }
        throw new Error(message);
      }
      const transcript = typeof data?.text === "string" ? data.text.trim() : "";
      if (!transcript) throw new Error("No speech was detected. Please try again.");
       const voicePrompt = input.trim() ? `${input.trim()} ${transcript}` : transcript;
       setInput("");
       speakNextRef.current = true;
       void sendMessage({ text: voicePrompt });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not transcribe that recording.");
    } finally {
      setVoiceState("idle");
    }
  };

  // Deep link: /assistant?q=... asks Wingman straight away (used by the report card page).
  const autoSent = useRef(false);
  useEffect(() => {
    const q = searchParams.get("q");
    if (!q || !token || autoSent.current) return;
    autoSent.current = true;
    setSearchParams({}, { replace: true });
    void sendMessage({ text: q });
  }, [searchParams, token, sendMessage, setSearchParams]);

  const copy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const reset = () => {
    setMessages([]);
    window.localStorage.removeItem(STORAGE_KEY);
    textareaRef.current?.focus();
  };

  const markSubmitted = (callId: string) => {
    setSubmitted((prev) => {
      const next = [...prev, callId];
      try {
        window.localStorage.setItem(SUBMITTED_KEY, JSON.stringify(next.slice(-100)));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const confirmLeave = async (callId: string, draft: any) => {
    if (!user) return;
    setSubmitting(callId);
    const { error: insertError } = await (supabase as any).from("leave_requests").insert({
      user_id: user.id,
      leave_type: draft.leave_type,
      start_date: draft.start_date,
      end_date: draft.end_date || draft.start_date,
      reason: draft.reason || null,
      is_half_day: !!draft.is_half_day,
      half_day_period: draft.is_half_day ? draft.half_day_period || "first_half" : null,
    });
    setSubmitting(null);
    if (insertError) {
      toast.error(insertError.message || "Could not submit the leave request.");
      return;
    }
    invalidateLeaveSummary(user.id);
    markSubmitted(callId);
    toast.success("Leave request sent for approval");
  };

  const confirmEvent = async (callId: string, draft: any) => {
    if (!user || submitted.includes(callId)) return;
    setSubmitting(callId);
    const { data: event, error: eventError } = await (supabase as any)
      .from("events")
      .insert({
        created_by: user.id,
        title: draft.title,
        description: draft.description || null,
        start_at: draft.start_at,
        end_at: draft.end_at || null,
        location_type: draft.location_type,
        meeting_link: draft.location_type === "virtual" ? draft.meeting_link || null : null,
        venue: draft.location_type === "f2f" ? draft.venue || null : null,
        visibility: draft.visibility,
        reminder_minutes: Number(draft.reminder_minutes) || 10,
      })
      .select("id")
      .single();

    if (eventError || !event) {
      setSubmitting(null);
      toast.error(eventError?.message || "Could not create the event.");
      return;
    }

    const invitees = Array.isArray(draft.invitees) ? draft.invitees : [];
    const { error: inviteError } = draft.visibility === "specific" && invitees.length
      ? await (supabase as any).from("event_invitees").insert(
          invitees.map((person: any) => ({ event_id: event.id, user_id: person.id })),
        )
      : { error: null };

    setSubmitting(null);
    markSubmitted(callId);
    if (inviteError) {
      toast.error(`Event created, but invitees could not be added: ${inviteError.message}`);
      return;
    }
    toast.success("Event created");
  };

  const confirmTask = async (callId: string, draft: any) => {
    if (!user || submitted.includes(callId)) return;
    setSubmitting(callId);
    const { error } = await (supabase as any).from("focus_tasks").insert({
      user_id: draft.assignee.id,
      title: draft.title,
      due_date: draft.due_date || null,
      estimated_hours: draft.estimated_hours ?? null,
    });
    setSubmitting(null);
    if (error) {
      toast.error(error.message || "Could not create the task.");
      return;
    }
    markSubmitted(callId);
    toast.success(`Task assigned to ${draft.assignee.name}`);
  };

  const renderTaskDraft = (part: any) => {
    const callId = part.toolCallId as string;
    const output = part.output;
    if (part.state !== "output-available" || !output) {
      return <div key={callId} className="my-2 text-xs text-muted-foreground"><Shimmer>Preparing the task…</Shimmer></div>;
    }
    if (output.error) {
      return (
        <div key={callId} className="my-2 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{output.error}</span>
        </div>
      );
    }
    const d = output.draft;
    if (!d) return null;
    const done = submitted.includes(callId);
    return (
      <div key={callId} className="my-3 w-full max-w-md rounded-2xl border border-primary/30 bg-background/70 p-4 shadow-lg">
        <p className="mb-2 text-sm font-semibold">{done ? "Task created" : "Confirm task"}</p>
        <p className="mb-3 text-sm font-semibold">{d.title}</p>
        <div className="space-y-2 text-xs">
          <div className="flex items-start gap-2"><Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{d.assignee.name}</span></div>
          {d.due_date && <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>Due {format(new Date(d.due_date + "T00:00:00"), "d MMM yyyy")}</span></div>}
          {d.estimated_hours != null && <div className="flex items-start gap-2"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{d.estimated_hours} h estimated</span></div>}
        </div>
        {done ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success"><CheckCircle2 className="h-3.5 w-3.5" /> Assigned</p>
        ) : (
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => confirmTask(callId, d)} disabled={submitting === callId}>{submitting === callId ? "Creating…" : "Confirm & assign"}</Button>
            <Button size="sm" variant="outline" onClick={() => markSubmitted(callId)} disabled={submitting === callId}>Dismiss</Button>
          </div>
        )}
      </div>
    );
  };


  const isEmpty = messages.length === 0;

  const renderDraft = (part: any) => {
    const callId = part.toolCallId as string;
    const output = part.output;
    if (part.state !== "output-available" || !output) {
      return (
        <div key={callId} className="my-2 inline-flex items-center gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
          <Shimmer>Preparing your leave request…</Shimmer>
        </div>
      );
    }
    if (output.error) {
      return (
        <div key={callId} className="my-2 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{output.error}</span>
        </div>
      );
    }
    const d = output.draft;
    if (!d) return null;
    const done = submitted.includes(callId);
    const range = d.is_half_day
      ? `${pretty(d.start_date)} · ${d.half_day_period === "second_half" ? "Second half" : "First half"}`
      : d.end_date && d.end_date !== d.start_date
        ? `${pretty(d.start_date)} → ${pretty(d.end_date)}`
        : pretty(d.start_date);

    return (
      <div key={callId} className="my-3 w-full max-w-md rounded-2xl border border-primary/30 bg-background/70 p-4 shadow-lg">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Send className="h-3.5 w-3.5" />
          </span>
          <p className="text-sm font-semibold">{done ? "Leave request submitted" : "Confirm your leave request"}</p>
        </div>
        <dl className="space-y-1.5 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Type</dt>
            <dd className="font-medium">{d.leave_type}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Dates</dt>
            <dd className="text-right font-medium">{range}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Counted days</dt>
            <dd className="font-medium">{d.working_days}</dd>
          </div>
          {d.available_before !== null && d.available_before !== undefined && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Balance after</dt>
              <dd className={cn("font-medium", (d.available_after ?? 0) < 0 && "text-destructive")}>
                {d.available_after} of {d.available_before}
              </dd>
            </div>
          )}
          {d.reason && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Reason</dt>
              <dd className="text-right font-medium">{d.reason}</dd>
            </div>
          )}
        </dl>
        {done ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> Sent for approval
          </p>
        ) : (
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => confirmLeave(callId, d)} disabled={submitting === callId}>
              {submitting === callId ? "Submitting…" : "Confirm & submit"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => markSubmitted(callId)} disabled={submitting === callId}>
              Dismiss
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderEventDraft = (part: any) => {
    const callId = part.toolCallId as string;
    const output = part.output;
    if (part.state !== "output-available" || !output) {
      return <div key={callId} className="my-2 text-xs text-muted-foreground"><Shimmer>Preparing your event…</Shimmer></div>;
    }
    if (output.error) {
      return (
        <div key={callId} className="my-2 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{output.error}</span>
        </div>
      );
    }
    const d = output.draft;
    if (!d) return null;
    const done = submitted.includes(callId);
    const start = new Date(d.start_at);
    const end = d.end_at ? new Date(d.end_at) : null;
    const audience = d.visibility === "everyone"
      ? "Everyone"
      : (d.invitees ?? []).map((person: any) => person.name).join(", ");

    return (
      <div key={callId} className="my-3 w-full max-w-md rounded-2xl border border-primary/30 bg-background/70 p-4 shadow-lg">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary"><CalendarDays className="h-3.5 w-3.5" /></span>
          <p className="text-sm font-semibold">{done ? "Event created" : "Confirm your event"}</p>
        </div>
        <p className="mb-3 text-sm font-semibold">{d.title}</p>
        <div className="space-y-2 text-xs">
          <div className="flex items-start gap-2"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{format(start, "EEE, d MMM yyyy · h:mm a")}{end ? ` – ${format(end, "h:mm a")}` : ""}</span></div>
          {(d.meeting_link || d.venue) && (
            <div className="flex items-start gap-2">{d.location_type === "virtual" ? <Video className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />}<span>{d.location_type === "virtual" ? d.meeting_link : d.venue}</span></div>
          )}
          <div className="flex items-start gap-2"><Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{audience}</span></div>
          <div className="flex items-start gap-2"><Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{d.reminder_minutes === 1440 ? "1 day" : `${d.reminder_minutes} minutes`} before</span></div>
          {d.description && <p className="border-t border-border/60 pt-2 text-muted-foreground">{d.description}</p>}
        </div>
        {done ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success"><CheckCircle2 className="h-3.5 w-3.5" /> Added to Events & Planner</p>
        ) : (
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => confirmEvent(callId, d)} disabled={submitting === callId}>{submitting === callId ? "Creating…" : "Confirm & create"}</Button>
            <Button size="sm" variant="outline" onClick={() => markSubmitted(callId)} disabled={submitting === callId}>Dismiss</Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-7rem)] w-full max-w-4xl flex-col gap-4 px-1 sm:px-0">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[38rem] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, hsl(var(--primary)/0.55) 0%, hsl(var(--secondary)/0.35) 45%, transparent 70%)",
        }}
      />

      <header className="wm-3d-panel relative z-10 flex items-center justify-between gap-3 rounded-2xl p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-bold leading-tight sm:text-xl">Ask Wingman</h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              Your work assistant for quick answers, leave requests, and events.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
        {canSpeak && (
          <Button
            variant={voiceReplies ? "secondary" : "outline"}
            size="sm"
            onClick={toggleVoiceReplies}
            aria-pressed={voiceReplies}
            aria-label={voiceReplies ? "Turn off voice replies" : "Turn on voice replies"}
            title={voiceReplies ? "Voice replies on" : "Voice replies off"}
            className="gap-1.5"
          >
            {voiceReplies ? <Volume2 className="h-3.5 w-3.5 text-primary" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceReplies ? "Voice on" : "Voice off"}</span>
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={reset} disabled={isEmpty || busy} className="shrink-0 gap-1.5">
          <RefreshCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New conversation</span>
        </Button>
        </div>
      </header>

      <div className="wm-3d-panel relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
        <Conversation className="flex-1">
          <ConversationContent className="gap-5 p-4 sm:p-6">
            {isEmpty ? (
              <div className="flex h-full flex-col items-center justify-center gap-6 py-8 text-center">
                <span className="wingman-orb !h-20 !w-20">
                <img
                  src={wingmanMark}
                  alt=""
                  width={512}
                  height={512}
                  loading="lazy"
                  className="h-12 w-12 drop-shadow-[0_6px_10px_hsl(var(--primary)/0.5)]"
                />
                </span>
                <div className="space-y-1.5">
                  <h2 className="font-heading text-xl font-bold sm:text-2xl">How can I help?</h2>
                  <p className="mx-auto max-w-md text-sm text-muted-foreground">
                     Ask about your work, apply for leave, or speak an event request and confirm it in one tap.
                  </p>
                </div>
                <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => send(s.prompt)}
                      className="wm-3d-card group rounded-2xl p-3 text-left"
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <span className="wm-3d-chip flex h-7 w-7 items-center justify-center rounded-lg text-primary">
                          <s.icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-sm font-semibold">{s.label}</span>
                      </div>
                      <p className="line-clamp-2 text-xs text-muted-foreground">{s.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const text = textOf(m);
                const usedData = m.parts.some((p: any) => p.type?.startsWith("tool-"));
                const drafts = m.parts.filter((p: any) => p.type === "tool-draft_leave_request");
                const eventDrafts = m.parts.filter((p: any) => p.type === "tool-draft_event");
                return (
                  <Message from={m.role} key={m.id}>
                    <MessageContent
                      className={cn(
                        m.role === "user"
                          ? "rounded-2xl bg-primary px-4 py-2.5 text-primary-foreground"
                          : "bg-transparent p-0 text-foreground",
                      )}
                    >
                      {m.role === "assistant" && usedData && (
                        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px] text-muted-foreground">
                          <Database className="h-3 w-3 text-primary" />
                          Answered from your live data
                        </div>
                      )}
                      {text ? (
                        m.role === "assistant" ? (
                          <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-heading prose-table:text-xs">
                            <MessageResponse>{text}</MessageResponse>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed">{text}</p>
                        )
                      ) : null}
                      {m.role === "assistant" && drafts.map((p: any) => renderDraft(p))}
                       {m.role === "assistant" && eventDrafts.map((p: any) => renderEventDraft(p))}
                      {m.role === "assistant" && m.parts.filter((p: any) => p.type === "tool-draft_task").map((p: any) => renderTaskDraft(p))}
                      {m.role === "assistant" && text && (
                        <div className="mt-2 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => copy(m.id, text)}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="h-3 w-3" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                        {canSpeak && (
                          <button
                            type="button"
                            onClick={() => playMessage(m.id, text)}
                            aria-label={speakingId === m.id ? "Stop reading" : "Read aloud"}
                            className={cn(
                              "inline-flex items-center gap-1 text-[11px] transition-colors hover:text-foreground",
                              speakingId === m.id ? "text-primary animate-pulse" : "text-muted-foreground",
                            )}
                          >
                            {speakingId === m.id ? (
                              <><Square className="h-3 w-3" /> Stop</>
                            ) : (
                              <><Volume2 className="h-3 w-3" /> Listen</>
                            )}
                          </button>
                        )}
                        </div>
                      )}
                    </MessageContent>
                  </Message>
                );
              })
            )}

            {busy && (
              <div className="flex items-center gap-2 pl-1">
                <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                <Shimmer className="text-sm">
                  {status === "submitted" ? "Reading your data…" : "Thinking…"}
                </Shimmer>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error.message}
              </div>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div className="relative border-t border-border/40 p-3 sm:p-4">
          <PromptInput
            className="wm-3d-composer"
            onSubmit={(e: any) => {
              e?.preventDefault?.();
              send(input);
            }}
          >
            <PromptInputTextarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask, apply for leave, or speak an event…"
            />
            <PromptInputFooter className="gap-2">
              <span className="min-w-0 flex-1 pl-1 text-[11px] text-muted-foreground">
                 Leave requests and events are only saved after you confirm.
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <WingmanVoiceControl
                  state={voiceState}
                  recording={recordingRef.current}
                  disabled={busy}
                  onStart={startVoiceInput}
                  onStop={stopVoiceInput}
                  onCancel={() => {
                    if (recordingRef.current) discardWavRecording(recordingRef.current);
                    recordingRef.current = null;
                    setVoiceState("idle");
                  }}
                />
                <PromptInputSubmit status={busy ? status : undefined} onStop={stop} disabled={!busy && !input.trim()} />
              </div>
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}
