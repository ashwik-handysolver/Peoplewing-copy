import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Megaphone, Target, Vote, Gamepad2, Trophy, CheckCircle2, Gift } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const COLOR_MAP: Record<string, string> = {
  violet: "from-violet-500/30 via-fuchsia-500/20 to-pink-500/10 border-violet-400/40",
  blue: "from-sky-500/30 via-blue-500/20 to-indigo-500/10 border-sky-400/40",
  emerald: "from-emerald-500/30 via-teal-500/20 to-cyan-500/10 border-emerald-400/40",
  amber: "from-amber-500/30 via-orange-500/20 to-rose-500/10 border-amber-400/40",
  rose: "from-rose-500/30 via-pink-500/20 to-fuchsia-500/10 border-rose-400/40",
};

function PlayfulHero() {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold font-display text-foreground flex items-center gap-2">
        Playground
        <Gamepad2 className="h-5 w-5 text-primary" />
      </h1>
      <p className="text-sm text-muted-foreground mt-1">
        Announcements, team goals, and polls, all in one place.
      </p>
    </div>
  );
}

type Announcement = { id: string; title: string; message: string; color: string; emoji: string | null; created_at: string; created_by: string };
type TeamGoal = { id: string; title: string; description: string | null; reward: string | null; progress: number; target_date: string | null; is_complete: boolean; created_at: string };
type PollOption = { id: string; poll_id: string; label: string; position: number };
type Poll = { id: string; question: string; closes_at: string | null; show_results_before_close: boolean; is_closed: boolean; created_at: string };

export default function Playground() {
  const { user } = useAuth();
  const [tab, setTab] = useState("announcements");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [goals, setGoals] = useState<TeamGoal[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [options, setOptions] = useState<PollOption[]>([]);
  const [votes, setVotes] = useState<{ id: string; poll_id: string; option_id: string; user_id: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [a, g, p, o, v] = await Promise.all([
      supabase.from("playground_announcements").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_team_goals").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_polls").select("*").order("created_at", { ascending: false }),
      supabase.from("playground_poll_options").select("*").order("position", { ascending: true }),
      supabase.from("playground_poll_votes").select("id, poll_id, option_id, user_id"),
    ]);
    setAnnouncements((a.data as any) || []);
    setGoals((g.data as any) || []);
    setPolls((p.data as any) || []);
    setOptions((o.data as any) || []);
    setVotes((v.data as any) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // Debounce reloads: a single admin action can fire several row events
    // across these tables, and each one used to trigger 5 parallel queries.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => load(), 600);
    };
    const ch = supabase
      .channel("playground-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "playground_announcements" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "playground_team_goals" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "playground_polls" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "playground_poll_options" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "playground_poll_votes" }, reload)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(ch);
    };
  }, []);


  const isPollClosed = (poll: Poll) =>
    poll.is_closed || (!!poll.closes_at && new Date(poll.closes_at).getTime() <= Date.now());

  const vote = async (poll: Poll, optionId: string) => {
    if (!user) return;
    if (isPollClosed(poll)) { toast.error("This poll is closed."); return; }
    const existing = votes.find((v) => v.poll_id === poll.id && v.user_id === user.id);
    if (existing) {
      const { error } = await supabase.from("playground_poll_votes").update({ option_id: optionId }).eq("id", existing.id);
      if (error) toast.error(error.message); else toast.success("Vote updated!");
    } else {
      const { error } = await supabase.from("playground_poll_votes").insert({ poll_id: poll.id, option_id: optionId, user_id: user.id });
      if (error) toast.error(error.message); else toast.success("Vote recorded! 🗳️");
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-10 animate-fade-in">
      <PlayfulHero />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-3 mb-6 h-auto p-1 bg-background/60 backdrop-blur border border-border/60 rounded-2xl">
          <TabsTrigger value="announcements" className="rounded-xl py-2.5 gap-2 data-[state=active]:bg-gradient-to-br data-[state=active]:from-fuchsia-500/20 data-[state=active]:to-violet-500/10 data-[state=active]:text-foreground">
            <Megaphone className="h-4 w-4" /> Announcements
            <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-semibold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/30 tabular-nums">{announcements.length}</span>
          </TabsTrigger>
          <TabsTrigger value="goals" className="rounded-xl py-2.5 gap-2 data-[state=active]:bg-gradient-to-br data-[state=active]:from-emerald-500/20 data-[state=active]:to-teal-500/10 data-[state=active]:text-foreground">
            <Target className="h-4 w-4" /> Team Goals
            <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 tabular-nums">{goals.length}</span>
          </TabsTrigger>
          <TabsTrigger value="polls" className="rounded-xl py-2.5 gap-2 data-[state=active]:bg-gradient-to-br data-[state=active]:from-sky-500/20 data-[state=active]:to-indigo-500/10 data-[state=active]:text-foreground">
            <Vote className="h-4 w-4" /> Polls
            <span className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-400/30 tabular-nums">{polls.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="announcements" className="space-y-4 animate-fade-in">
          {loading ? null : announcements.length === 0 ? (
            <EmptyState icon={<Megaphone className="h-8 w-8" />} text="No announcements yet — check back soon!" />
          ) : announcements.map((a) => (
            <Card key={a.id} className={cn("p-5 border bg-gradient-to-br backdrop-blur-md hover-scale", COLOR_MAP[a.color] || COLOR_MAP.violet)}>
              <div className="flex items-start gap-4">
                <div className="text-3xl shrink-0">{a.emoji || "📣"}</div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-lg font-semibold">{a.title}</h3>
                  <p className="text-sm text-foreground/90 mt-1 whitespace-pre-wrap">{a.message}</p>
                  <p className="text-xs text-muted-foreground mt-3">{format(new Date(a.created_at), "MMM d, yyyy · h:mm a")}</p>
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="goals" className="space-y-4 animate-fade-in">
          {loading ? null : goals.length === 0 ? (
            <EmptyState icon={<Target className="h-8 w-8" />} text="No team goals yet — big things coming!" />
          ) : goals.map((g) => (
            <Card key={g.id} className={cn(
              "p-5 border bg-gradient-to-br backdrop-blur-md hover-scale",
              g.is_complete ? "from-emerald-500/30 via-teal-500/20 to-cyan-500/10 border-emerald-400/50" : "from-emerald-500/15 via-teal-500/10 to-sky-500/5 border-emerald-400/30"
            )}>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  {g.is_complete ? <Trophy className="h-5 w-5 text-amber-400" /> : <Target className="h-5 w-5 text-emerald-400" />}
                  <h3 className="font-display text-lg font-semibold">{g.title}</h3>
                </div>
                {g.target_date && (
                  <span className="text-xs px-2 py-1 rounded-full bg-background/50 border border-border/50 text-muted-foreground shrink-0">
                    by {format(new Date(g.target_date), "MMM d")}
                  </span>
                )}
              </div>
              {g.description && <p className="text-sm text-foreground/90 mb-3 whitespace-pre-wrap">{g.description}</p>}
              {g.reward && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 mb-3">
                  <Gift className="h-4 w-4 text-amber-400 shrink-0" />
                  <p className="text-sm"><span className="font-semibold">Reward:</span> {g.reward}</p>
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span className="font-semibold text-foreground">{g.progress}%</span>
                </div>
                <div className="h-3 rounded-full bg-background/50 overflow-hidden border border-border/40">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 transition-all duration-700"
                    style={{ width: `${g.progress}%` }}
                  />
                </div>
              </div>
              {g.is_complete && (
                <div className="mt-3 flex items-center gap-2 text-emerald-300 text-sm font-medium">
                  <CheckCircle2 className="h-4 w-4" /> Goal achieved! 🎉
                </div>
              )}
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="polls" className="space-y-4 animate-fade-in">
          {loading ? null : polls.length === 0 ? (
            <EmptyState icon={<Vote className="h-8 w-8" />} text="No polls yet — your vote will matter soon!" />
          ) : polls.map((poll) => {
            const pollOpts = options.filter((o) => o.poll_id === poll.id);
            const pollVotes = votes.filter((v) => v.poll_id === poll.id);
            const myVote = pollVotes.find((v) => v.user_id === user?.id);
            const closed = isPollClosed(poll);
            const showResults = !!myVote || closed || poll.show_results_before_close;
            const total = pollVotes.length || 1;
            return (
              <Card key={poll.id} className="p-5 border bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-violet-500/5 border-sky-400/30 backdrop-blur-md hover-scale">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-start gap-2">
                    <Vote className="h-5 w-5 text-sky-400 mt-0.5" />
                    <h3 className="font-display text-lg font-semibold">{poll.question}</h3>
                  </div>
                  {closed && (
                    <span className="text-xs px-2 py-1 rounded-full bg-muted/60 text-muted-foreground shrink-0">Closed</span>
                  )}
                </div>
                <div className="space-y-2">
                  {pollOpts.map((o) => {
                    const count = pollVotes.filter((v) => v.option_id === o.id).length;
                    const pct = Math.round((count / total) * 100);
                    const mine = myVote?.option_id === o.id;
                    return (
                      <button
                        key={o.id}
                        onClick={() => vote(poll, o.id)}
                        disabled={closed}
                        className={cn(
                          "relative w-full text-left rounded-xl border px-4 py-3 overflow-hidden transition-all",
                          mine ? "border-sky-400/70 bg-sky-500/15 shadow-[0_0_18px_hsl(210_90%_60%/0.25)]" : "border-border/50 bg-background/40 hover:border-sky-400/50 hover:bg-sky-500/5",
                          closed && "cursor-not-allowed opacity-90"
                        )}
                      >
                        {showResults && (
                          <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500/25 to-indigo-500/15 transition-all duration-500" style={{ width: `${pct}%` }} />
                        )}
                        <div className="relative flex items-center justify-between gap-3">
                          <span className="font-medium">{o.label} {mine && "✓"}</span>
                          {showResults && <span className="text-xs font-semibold tabular-nums">{pct}% · {count}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground mt-3">
                  {pollVotes.length} vote{pollVotes.length === 1 ? "" : "s"}
                  {poll.closes_at && !closed && ` · closes ${format(new Date(poll.closes_at), "MMM d, h:mm a")}`}
                  {poll.closes_at && closed && ` · closed ${format(new Date(poll.closes_at), "MMM d, h:mm a")}`}
                </p>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <Card className="p-12 flex flex-col items-center text-center bg-background/40 backdrop-blur border-dashed border-border/60">
      <div className="h-16 w-16 rounded-2xl bg-muted/40 flex items-center justify-center text-muted-foreground mb-3">{icon}</div>
      <p className="text-muted-foreground">{text}</p>
    </Card>
  );
}
