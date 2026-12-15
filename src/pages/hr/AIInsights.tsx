import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  RefreshCcw,
  Database,
  TrendingUp,
  CalendarDays,
  IndianRupee,
  Target,
  Copy,
  Check,
  Loader2,
  UserPlus,
  X,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import wingmanMark from "@/assets/wingman-ai.png";
import { WingmanVoiceControl } from "@/components/WingmanVoiceControl";

const STORAGE_KEY = "peoplewing-wingman-chat";
const ASSIGNED_KEY = "peoplewing-wingman-assigned-goals";

type GoalDraft = {
  title: string;
  description: string | null;
  due_date: string;
  priority: "low" | "medium" | "high";
  estimated_hours: number | null;
  project_id: string | null;
  project_name: string | null;
  assignees: { id: string; name: string }[];
};

type DirectoryMember = { id: string; full_name: string };
type ProjectOption = { id: string; name: string };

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

const SUGGESTIONS = [
  {
    icon: UserPlus,
    label: "Assign a goal",
    prompt: "Create a high-priority goal for a team member, due next Friday. Ask me for the member and goal details.",
  },
  {
    icon: CalendarDays,
    label: "Leave pulse",
    prompt: "Who is on leave over the next 14 days, and which leave types are being used the most this quarter?",
  },
  {
    icon: TrendingUp,
    label: "Attendance trends",
    prompt: "Summarise attendance for the last 30 days. Highlight late arrivals, WFH usage and anyone with an unusual pattern.",
  },
  {
    icon: Target,
    label: "Workload check",
    prompt: "Compare estimated vs consumed hours on goals this month per person. Who is overloaded and who has headroom?",
  },
  {
    icon: IndianRupee,
    label: "Payroll snapshot",
    prompt: "Give me a payroll snapshot for the most recent generated month: total net pay, average, and biggest month over month changes.",
  },
];

export default function AIInsights() {
  const [token, setToken] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [members, setMembers] = useState<DirectoryMember[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [goalEdits, setGoalEdits] = useState<Record<string, GoalDraft>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [assignedIds, setAssignedIds] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(ASSIGNED_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recordingRef = useRef<WavRecording | null>(null);
  const initialMessages = useMemo(loadMessages, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
    Promise.all([
      supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name"),
      supabase.from("projects").select("id, name").order("name"),
    ]).then(([memberResult, projectResult]) => {
      setMembers((memberResult.data as DirectoryMember[]) ?? []);
      setProjects((projectResult.data as ProjectOption[]) ?? []);
    });
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-insights`,
        headers: () => ({
          Authorization: `Bearer ${token ?? ""}`,
        }),
      }),
    [token],
  );

  const { messages, sendMessage, status, stop, setMessages, error } = useChat({
    id: "wingman",
    messages: initialMessages,
    transport,
    onError: (err) => toast.error(err.message || "Something went wrong talking to the assistant."),
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* quota — ignore */
    }
  }, [messages]);

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (!busy) textareaRef.current?.focus();
  }, [busy]);

  useEffect(() => () => {
    if (recordingRef.current) discardWavRecording(recordingRef.current);
  }, []);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    setInput("");
    void sendMessage({ text: value });
  };

  const startVoiceInput = async () => {
    if (busy || voiceState !== "idle") return;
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
      send(voicePrompt);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not transcribe that recording.");
    } finally {
      setVoiceState("idle");
    }
  };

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

  const rememberAssigned = (callId: string) => {
    setAssignedIds((current) => {
      const next = [...new Set([...current, callId])].slice(-100);
      window.localStorage.setItem(ASSIGNED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateGoalDraft = (callId: string, original: GoalDraft, patch: Partial<GoalDraft>) => {
    setGoalEdits((current) => ({ ...current, [callId]: { ...(current[callId] ?? original), ...patch } }));
  };

  const confirmGoals = async (callId: string, original: GoalDraft) => {
    const draft = goalEdits[callId] ?? original;
    if (assignedIds.includes(callId) || assigningId || !draft.title.trim() || !draft.due_date || !draft.assignees.length) return;
    const assigneeIds = draft.assignees.map((person) => person.id);
    const [{ data: activeRows }, { data: projectRow }] = await Promise.all([
      supabase.from("profiles").select("id").in("id", assigneeIds).eq("is_active", true),
      draft.project_id
        ? supabase.from("projects").select("id").eq("id", draft.project_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const activeIds = new Set((activeRows ?? []).map((row) => row.id));
    const invalidAssignee = assigneeIds.some((id) => !activeIds.has(id));
    if (invalidAssignee) {
      toast.error("One of the selected members is no longer active. Please update the draft.");
      return;
    }
    if (draft.project_id && !projectRow) {
      toast.error("The selected project is no longer available. Please update the draft.");
      return;
    }
    if (draft.due_date < new Date().toLocaleDateString("en-CA")) {
      toast.error("The due date cannot be in the past.");
      return;
    }
    if (draft.estimated_hours !== null && (!Number.isFinite(Number(draft.estimated_hours)) || Number(draft.estimated_hours) < 0)) {
      toast.error("Estimated hours must be zero or more.");
      return;
    }
    setAssigningId(callId);
    const { data: sessionData } = await supabase.auth.getSession();
    const creatorId = sessionData.session?.user.id;
    if (!creatorId) {
      setAssigningId(null);
      toast.error("Your session expired. Please sign in again.");
      return;
    }
    const rows = draft.assignees.map((person) => ({
      title: draft.title.trim(),
      description: draft.description?.trim() || null,
      due_date: draft.due_date,
      priority: draft.priority,
      estimated_hours: draft.estimated_hours === null ? null : Number(draft.estimated_hours),
      project_id: draft.project_id,
      assignee_id: person.id,
      created_by: creatorId,
    }));
    const { error: insertError } = await supabase.from("goals").insert(rows);
    setAssigningId(null);
    if (insertError) {
      toast.error(insertError.message || "The goals could not be assigned.");
      return;
    }
    rememberAssigned(callId);
    toast.success(`${rows.length} goal${rows.length === 1 ? "" : "s"} assigned`);
  };

  const renderGoalDraft = (part: any) => {
    const callId = String(part.toolCallId ?? "");
    const output = part.output;
    if (part.state !== "output-available" || !output) {
      return <div key={callId} className="my-2 text-xs text-muted-foreground"><Shimmer>Preparing goal draft…</Shimmer></div>;
    }
    if (output.error) {
      return (
        <div key={callId} className="my-2 flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {output.error}
        </div>
      );
    }
    const original = output.draft as GoalDraft;
    if (!original) return null;
    const draft = goalEdits[callId] ?? original;
    const assigned = assignedIds.includes(callId);
    const dismissed = dismissedIds.includes(callId);
    const availableToAdd = members.filter((member) => !draft.assignees.some((person) => person.id === member.id));
    if (dismissed) {
      return <p key={callId} className="my-2 text-xs text-muted-foreground">Goal draft dismissed.</p>;
    }
    return (
      <div key={callId} className="my-3 w-full max-w-xl rounded-lg border border-primary/30 bg-background/80 p-3 shadow-lg sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Target className="h-4 w-4" /></span>
          <div>
            <p className="text-sm font-semibold">{assigned ? "Goal assigned" : "Review goal assignment"}</p>
            <p className="text-[11px] text-muted-foreground">One goal will be created for each selected member.</p>
          </div>
        </div>
        <div className="space-y-3">
          <Input value={draft.title} disabled={assigned} aria-label="Goal title" onChange={(e) => updateGoalDraft(callId, original, { title: e.target.value })} />
          <Textarea value={draft.description ?? ""} disabled={assigned} rows={2} placeholder="Description (optional)" aria-label="Goal description" onChange={(e) => updateGoalDraft(callId, original, { description: e.target.value || null })} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input type="date" value={draft.due_date} disabled={assigned} aria-label="Due date" onChange={(e) => updateGoalDraft(callId, original, { due_date: e.target.value })} />
            <Select value={draft.priority} disabled={assigned} onValueChange={(priority: GoalDraft["priority"]) => updateGoalDraft(callId, original, { priority })}>
              <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
            </Select>
            <Input type="number" min="0" step="0.5" value={draft.estimated_hours ?? ""} disabled={assigned} placeholder="Hours" aria-label="Estimated hours" onChange={(e) => updateGoalDraft(callId, original, { estimated_hours: e.target.value === "" ? null : Number(e.target.value) })} />
          </div>
          <Select value={draft.project_id ?? "none"} disabled={assigned} onValueChange={(value) => {
            const project = projects.find((item) => item.id === value);
            updateGoalDraft(callId, original, { project_id: value === "none" ? null : value, project_name: project?.name ?? null });
          }}>
            <SelectTrigger aria-label="Project"><SelectValue placeholder="No project" /></SelectTrigger>
            <SelectContent><SelectItem value="none">No project</SelectItem>{projects.map((project) => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent>
          </Select>
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">Assign to</p>
            <div className="flex flex-wrap gap-1.5">
              {draft.assignees.map((person) => (
                <span key={person.id} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 text-xs">
                  {person.name}
                  {!assigned && <Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label={`Remove ${person.name}`} onClick={() => updateGoalDraft(callId, original, { assignees: draft.assignees.filter((item) => item.id !== person.id) })}><X className="h-3.5 w-3.5" /></Button>}
                </span>
              ))}
            </div>
            {!assigned && availableToAdd.length > 0 && (
              <Select value="" onValueChange={(id) => {
                const member = members.find((item) => item.id === id);
                if (member) updateGoalDraft(callId, original, { assignees: [...draft.assignees, { id: member.id, name: member.full_name }] });
              }}>
                <SelectTrigger className="mt-2"><SelectValue placeholder="Add another member" /></SelectTrigger>
                <SelectContent>{availableToAdd.map((member) => <SelectItem key={member.id} value={member.id}>{member.full_name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </div>
        </div>
        {assigned ? (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success"><CheckCircle2 className="h-4 w-4" /> Assigned to {draft.assignees.length} member{draft.assignees.length === 1 ? "" : "s"}</p>
        ) : (
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" size="sm" onClick={() => setDismissedIds((current) => [...new Set([...current, callId])])} disabled={assigningId === callId}>Dismiss</Button>
            <Button size="sm" onClick={() => confirmGoals(callId, original)} disabled={assigningId === callId || !draft.title.trim() || !draft.due_date || !draft.assignees.length}>
              {assigningId === callId ? "Assigning…" : `Assign to ${draft.assignees.length} member${draft.assignees.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        )}
      </div>
    );
  };

  const textOf = (m: UIMessage) =>
    m.parts.map((p: any) => (p.type === "text" ? p.text : "")).join("");

  const isEmpty = messages.length === 0;

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-7rem)] w-full max-w-5xl flex-col gap-4 px-1 sm:px-0">
      {/* Ambient glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[38rem] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, hsl(var(--primary)/0.55) 0%, hsl(var(--secondary)/0.35) 45%, transparent 70%)",
        }}
      />

      {/* Header */}
      <header className="wm-3d-panel relative z-10 flex items-center justify-between gap-3 rounded-2xl p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-bold leading-tight sm:text-xl">
              Wingman
            </h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              Ask about your people data or assign goals by voice.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={reset}
          disabled={isEmpty || busy}
          className="shrink-0 gap-1.5"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New conversation</span>
        </Button>
      </header>

      {/* Transcript */}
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
                  <h2 className="font-heading text-xl font-bold sm:text-2xl">
                    What would you like to know?
                  </h2>
                  <p className="mx-auto max-w-md text-sm text-muted-foreground">
                    Wingman reads your live app data and turns it into clear answers, trends and
                    things worth acting on.
                  </p>
                </div>
                <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s.label}
                      className="wm-3d-card group rounded-2xl p-3 text-left"
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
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
                const goalDrafts = m.parts.filter((p: any) => p.type === "tool-draft_goal_assignment");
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
                          Answered from live app data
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
                      {m.role === "assistant" && goalDrafts.map((part: any) => renderGoalDraft(part))}
                      {m.role === "assistant" && text && (
                        <button
                          type="button"
                          onClick={() => copy(m.id, text)}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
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

        {/* Composer */}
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
              placeholder="Say: Assign a goal to Asha, due next Friday…"
            />
            <PromptInputFooter className="gap-2">
              <span className="min-w-0 flex-1 pl-1 text-[11px] text-muted-foreground">
                Goals are assigned only after you confirm.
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
                <PromptInputSubmit
                  status={busy ? status : undefined}
                  onStop={stop}
                  disabled={!busy && !input.trim()}
                />
              </div>
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}
