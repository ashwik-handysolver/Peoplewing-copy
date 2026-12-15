import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Megaphone, Target, Vote, Plus, Trash2, PartyPopper, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const COLORS: { id: string; hex: string }[] = [
  { id: "violet", hex: "#8b5cf6" },
  { id: "blue", hex: "#0ea5e9" },
  { id: "emerald", hex: "#10b981" },
  { id: "amber", hex: "#f59e0b" },
  { id: "rose", hex: "#f43f5e" },
];

export default function PlaygroundAdmin() {
  const { user } = useAuth();
  const [tab, setTab] = useState("announcements");
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [options, setOptions] = useState<any[]>([]);
  const [votes, setVotes] = useState<any[]>([]);
  const [voters, setVoters] = useState<Record<string, { full_name: string | null; email: string | null }>>({});

  const load = async () => {
    const [a, g, p, o, v] = await Promise.all([
      supabase.from("playground_announcements").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_team_goals").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_polls").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_poll_options").select("*").order("position", { ascending: true }),
      supabase.from("playground_poll_votes").select("id, poll_id, option_id, user_id, created_at"),
    ]);
    setAnnouncements(a.data || []);
    setGoals(g.data || []);
    setPolls(p.data || []);
    setOptions(o.data || []);
    const voteRows = v.data || [];
    setVotes(voteRows);
    const ids = Array.from(new Set(voteRows.map((r: any) => r.user_id)));
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
      const map: Record<string, any> = {};
      (profs || []).forEach((p: any) => { map[p.id] = { full_name: p.full_name, email: p.email }; });
      setVoters(map);
    } else {
      setVoters({});
    }
  };

  useEffect(() => { load(); }, []);

  // ---- Announcements ----
  const [aOpen, setAOpen] = useState(false);
  const [aForm, setAForm] = useState({ title: "", message: "", color: "violet", emoji: "📣" });
  const saveAnnouncement = async () => {
    if (!user || !aForm.title.trim() || !aForm.message.trim()) return;
    const { error } = await supabase.from("playground_announcements").insert({ ...aForm, created_by: user.id });
    if (error) toast.error(error.message);
    else { toast.success("Announcement posted! 📣"); setAOpen(false); setAForm({ title: "", message: "", color: "violet", emoji: "📣" }); load(); }
  };
  const delAnnouncement = async (id: string) => {
    if (!confirm("Delete this announcement?")) return;
    const { error } = await supabase.from("playground_announcements").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  // ---- Team goals ----
  const [gOpen, setGOpen] = useState(false);
  const [gForm, setGForm] = useState({ id: "", title: "", description: "", reward: "", progress: 0, target_date: "", is_complete: false });
  const resetG = () => setGForm({ id: "", title: "", description: "", reward: "", progress: 0, target_date: "", is_complete: false });
  const saveGoal = async () => {
    if (!user || !gForm.title.trim()) return;
    const payload: any = {
      title: gForm.title,
      description: gForm.description || null,
      reward: gForm.reward || null,
      progress: Math.max(0, Math.min(100, Number(gForm.progress) || 0)),
      target_date: gForm.target_date || null,
      is_complete: gForm.is_complete,
    };
    if (gForm.id) {
      const { error } = await supabase.from("playground_team_goals").update(payload).eq("id", gForm.id);
      if (error) return toast.error(error.message);
      toast.success("Goal updated");
    } else {
      const { error } = await supabase.from("playground_team_goals").insert({ ...payload, created_by: user.id });
      if (error) return toast.error(error.message);
      toast.success("Team goal posted! 🎯");
    }
    setGOpen(false); resetG(); load();
  };
  const editGoal = (g: any) => {
    setGForm({
      id: g.id, title: g.title, description: g.description || "", reward: g.reward || "",
      progress: g.progress, target_date: g.target_date || "", is_complete: g.is_complete,
    });
    setGOpen(true);
  };
  const delGoal = async (id: string) => {
    if (!confirm("Delete this team goal?")) return;
    const { error } = await supabase.from("playground_team_goals").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  // ---- Polls ----
  const [pOpen, setPOpen] = useState(false);
  const [pForm, setPForm] = useState({ question: "", closes_at: "", show_results_before_close: true, options: ["", ""] });
  const resetP = () => setPForm({ question: "", closes_at: "", show_results_before_close: true, options: ["", ""] });
  const savePoll = async () => {
    if (!user || !pForm.question.trim()) return;
    const opts = pForm.options.map((s) => s.trim()).filter(Boolean);
    if (opts.length < 2) return toast.error("Add at least 2 options");
    const { data, error } = await supabase.from("playground_polls").insert({
      question: pForm.question,
      closes_at: pForm.closes_at || null,
      show_results_before_close: pForm.show_results_before_close,
      created_by: user.id,
    }).select().single();
    if (error || !data) return toast.error(error?.message || "Failed");
    const optsPayload = opts.map((label, i) => ({ poll_id: data.id, label, position: i }));
    const { error: oe } = await supabase.from("playground_poll_options").insert(optsPayload);
    if (oe) return toast.error(oe.message);
    toast.success("Poll launched! 🗳️");
    setPOpen(false); resetP(); load();
  };
  const togglePoll = async (poll: any) => {
    const { error } = await supabase.from("playground_polls").update({ is_closed: !poll.is_closed }).eq("id", poll.id);
    if (error) toast.error(error.message); else { toast.success(poll.is_closed ? "Reopened" : "Closed"); load(); }
  };
  const delPoll = async (id: string) => {
    if (!confirm("Delete this poll? Votes will also be removed.")) return;
    const { error } = await supabase.from("playground_polls").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); load(); }
  };

  return (
    <div className="max-w-5xl mx-auto pb-10 animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-fuchsia-500/30 to-sky-500/20 border border-border/50 flex items-center justify-center">
          <PartyPopper className="h-6 w-6 text-fuchsia-400" />
        </div>
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">Playground Admin</h1>
          <p className="text-sm text-muted-foreground">Post announcements, set team goals, and run polls. The team gets notified instantly.</p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-3 mb-6 h-auto p-1 rounded-2xl">
          <TabsTrigger value="announcements" className="rounded-xl py-2.5"><Megaphone className="h-4 w-4 mr-2" /> Announcements</TabsTrigger>
          <TabsTrigger value="goals" className="rounded-xl py-2.5"><Target className="h-4 w-4 mr-2" /> Team Goals</TabsTrigger>
          <TabsTrigger value="polls" className="rounded-xl py-2.5"><Vote className="h-4 w-4 mr-2" /> Polls</TabsTrigger>
        </TabsList>

        {/* Announcements */}
        <TabsContent value="announcements" className="space-y-3">
          <Dialog open={aOpen} onOpenChange={setAOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Announcement</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Announcement</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Title</Label><Input value={aForm.title} onChange={(e) => setAForm({ ...aForm, title: e.target.value })} /></div>
                <div><Label>Message</Label><Textarea rows={4} value={aForm.message} onChange={(e) => setAForm({ ...aForm, message: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Emoji</Label><Input value={aForm.emoji} onChange={(e) => setAForm({ ...aForm, emoji: e.target.value })} maxLength={2} /></div>
                  <div>
                    <Label>Color</Label>
                    <div className="flex gap-2 mt-1">
                      {COLORS.map((c) => (
                        <button key={c.id} type="button" onClick={() => setAForm({ ...aForm, color: c.id })}
                          className={`h-8 w-8 rounded-full border-2 ${aForm.color === c.id ? "border-foreground" : "border-transparent"}`}
                          style={{ background: c.hex }}
                          aria-label={c.id}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <DialogFooter><Button onClick={saveAnnouncement}>Post</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          {announcements.map((a) => (
            <Card key={a.id} className="p-4 flex items-start gap-3">
              <div className="text-2xl">{a.emoji || "📣"}</div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{a.title}</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.message}</p>
                <p className="text-xs text-muted-foreground mt-2">{format(new Date(a.created_at), "MMM d, yyyy · h:mm a")} · {a.color}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => delAnnouncement(a.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </Card>
          ))}
        </TabsContent>

        {/* Team Goals */}
        <TabsContent value="goals" className="space-y-3">
          <Dialog open={gOpen} onOpenChange={(o) => { setGOpen(o); if (!o) resetG(); }}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Team Goal</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{gForm.id ? "Edit" : "New"} Team Goal</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Title</Label><Input value={gForm.title} onChange={(e) => setGForm({ ...gForm, title: e.target.value })} /></div>
                <div><Label>Description</Label><Textarea rows={3} value={gForm.description} onChange={(e) => setGForm({ ...gForm, description: e.target.value })} /></div>
                <div><Label>Reward (e.g. "Team dinner if we hit this!")</Label><Input value={gForm.reward} onChange={(e) => setGForm({ ...gForm, reward: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Progress %</Label><Input type="number" min={0} max={100} value={gForm.progress} onChange={(e) => setGForm({ ...gForm, progress: Number(e.target.value) })} /></div>
                  <div><Label>Target date</Label><Input type="date" value={gForm.target_date} onChange={(e) => setGForm({ ...gForm, target_date: e.target.value })} /></div>
                </div>
                <div className="flex items-center justify-between">
                  <Label>Mark as complete</Label>
                  <Switch checked={gForm.is_complete} onCheckedChange={(v) => setGForm({ ...gForm, is_complete: v })} />
                </div>
              </div>
              <DialogFooter><Button onClick={saveGoal}>{gForm.id ? "Save" : "Post"}</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          {goals.map((g) => (
            <Card key={g.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold">{g.title} {g.is_complete && "🏆"}</p>
                  {g.description && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{g.description}</p>}
                  {g.reward && <p className="text-xs mt-1">🎁 {g.reward}</p>}
                  <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-400" style={{ width: `${g.progress}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{g.progress}% {g.target_date && `· by ${format(new Date(g.target_date), "MMM d")}`}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <Button variant="ghost" size="icon" onClick={() => editGoal(g)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => delGoal(g.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>

        {/* Polls */}
        <TabsContent value="polls" className="space-y-3">
          <Dialog open={pOpen} onOpenChange={(o) => { setPOpen(o); if (!o) resetP(); }}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Poll</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Poll</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Question</Label><Input value={pForm.question} onChange={(e) => setPForm({ ...pForm, question: e.target.value })} /></div>
                <div>
                  <Label>Options</Label>
                  <div className="space-y-2 mt-1">
                    {pForm.options.map((opt, i) => (
                      <div key={i} className="flex gap-2">
                        <Input value={opt} placeholder={`Option ${i + 1}`} onChange={(e) => {
                          const next = [...pForm.options]; next[i] = e.target.value; setPForm({ ...pForm, options: next });
                        }} />
                        {pForm.options.length > 2 && (
                          <Button variant="ghost" size="icon" onClick={() => {
                            const next = pForm.options.filter((_, idx) => idx !== i); setPForm({ ...pForm, options: next });
                          }}><X className="h-4 w-4" /></Button>
                        )}
                      </div>
                    ))}
                    {pForm.options.length < 6 && (
                      <Button variant="outline" size="sm" onClick={() => setPForm({ ...pForm, options: [...pForm.options, ""] })}>
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add option
                      </Button>
                    )}
                  </div>
                </div>
                <div><Label>Closes at (optional)</Label><Input type="datetime-local" value={pForm.closes_at} onChange={(e) => setPForm({ ...pForm, closes_at: e.target.value })} /></div>
                <div className="flex items-center justify-between">
                  <Label>Show results before close</Label>
                  <Switch checked={pForm.show_results_before_close} onCheckedChange={(v) => setPForm({ ...pForm, show_results_before_close: v })} />
                </div>
              </div>
              <DialogFooter><Button onClick={savePoll}>Launch</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          {polls.map((p) => {
            const opts = options.filter((o) => o.poll_id === p.id);
            const pollVotes = votes.filter((v) => v.poll_id === p.id);
            const timeClosed = !!p.closes_at && new Date(p.closes_at).getTime() <= Date.now();
            const closed = p.is_closed || timeClosed;
            const total = pollVotes.length;
            return (
              <Card key={p.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{p.question}</p>
                    <div className="mt-2 space-y-2">
                      {opts.map((o) => {
                        const optVotes = pollVotes.filter((v) => v.option_id === o.id);
                        const pct = total ? Math.round((optVotes.length / total) * 100) : 0;
                        return (
                          <div key={o.id} className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                            <div className="flex items-center justify-between gap-2 text-sm">
                              <span className="font-medium">{o.label}</span>
                              <span className="text-xs text-muted-foreground tabular-nums">{optVotes.length} vote{optVotes.length === 1 ? "" : "s"} · {pct}%</span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-sky-400 to-indigo-400" style={{ width: `${pct}%` }} />
                            </div>
                            {optVotes.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {optVotes.map((v) => {
                                  const prof = voters[v.user_id];
                                  const name = prof?.full_name || prof?.email || v.user_id.slice(0, 8);
                                  return (
                                    <span key={v.id} className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-200">
                                      {name}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      {closed ? (timeClosed && !p.is_closed ? "Closed (time elapsed)" : "Closed") : "Active"}
                      {p.closes_at && ` · ${closed ? "closed" : "closes"} ${format(new Date(p.closes_at), "MMM d, h:mm a")}`}
                      {` · ${total} total vote${total === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button variant="outline" size="sm" onClick={() => togglePoll(p)}>{p.is_closed ? "Reopen" : "Close"}</Button>
                    <Button variant="ghost" size="icon" onClick={() => delPoll(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>
    </div>
  );
}
