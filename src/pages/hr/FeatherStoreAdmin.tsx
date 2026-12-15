import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { FeatherIcon } from "@/components/Feather";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit2, Trash2, Sparkles, Repeat, CheckCircle2 } from "lucide-react";

const ACCENTS = ["violet", "amber", "emerald", "sky", "rose"];
const EMOJIS = ["🎁", "🏠", "☕", "🍕", "🎬", "📚", "🧘", "🎧", "✈️", "🏆", "🌟", "💤"];

interface Reward {
  id: string;
  title: string;
  description: string | null;
  cost: number;
  quantity_total: number;
  quantity_redeemed: number;
  emoji: string;
  accent: string;
  is_active: boolean;
}

export default function FeatherStoreAdmin() {
  const { user } = useAuth();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Reward> | null>(null);

  const load = async () => {
    setLoading(true);
    const [rw, rd, pr] = await Promise.all([
      (supabase as any).from("feather_rewards").select("*").order("created_at", { ascending: false }),
      (supabase as any).from("feather_redemptions").select("*, reward:feather_rewards(title,emoji,accent)").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id, full_name"),
    ]);
    setRewards(rw.data || []);
    setRedemptions(rd.data || []);
    const p: Record<string, string> = {};
    (pr.data || []).forEach((x: any) => { p[x.id] = x.full_name; });
    setProfiles(p);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing({ title: "", description: "", cost: 100, quantity_total: 10, emoji: "🎁", accent: "violet", is_active: true });
    setEditOpen(true);
  };
  const openEdit = (r: Reward) => { setEditing({ ...r }); setEditOpen(true); };

  const save = async () => {
    if (!editing?.title || !editing.cost || !editing.quantity_total) {
      return toast.error("Title, cost, and quantity are required");
    }
    const payload = {
      title: editing.title,
      description: editing.description || null,
      cost: Number(editing.cost),
      quantity_total: Number(editing.quantity_total),
      emoji: editing.emoji || "🎁",
      accent: editing.accent || "violet",
      is_active: editing.is_active ?? true,
    };
    let error;
    if (editing.id) {
      ({ error } = await (supabase as any).from("feather_rewards").update(payload).eq("id", editing.id));
    } else {
      ({ error } = await (supabase as any).from("feather_rewards").insert({ ...payload, created_by: user?.id }));
    }
    if (error) return toast.error(error.message);
    toast.success(editing.id ? "Reward updated" : "Reward created");
    setEditOpen(false); setEditing(null); load();
  };

  const remove = async (r: Reward) => {
    if (r.quantity_redeemed > 0) {
      // soft-disable to keep redemption history intact
      const { error } = await (supabase as any).from("feather_rewards").update({ is_active: false }).eq("id", r.id);
      if (error) return toast.error(error.message);
      toast.success("Reward archived (has redemption history)");
    } else {
      if (!confirm(`Delete "${r.title}"?`)) return;
      const { error } = await (supabase as any).from("feather_rewards").delete().eq("id", r.id);
      if (error) return toast.error(error.message);
      toast.success("Deleted");
    }
    load();
  };

  return (
    <div className="relative">
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 left-1/3 w-[500px] h-[500px] rounded-full bg-violet-500/10 blur-3xl" />
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <FeatherIcon size={28} />
            <h1 className="font-display text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-amber-300 via-pink-300 to-violet-300">
              Feather Store · Admin
            </h1>
          </div>
          <p className="text-muted-foreground">Create rewards and see who's redeemed what.</p>
        </div>
        <Button onClick={openNew} className="bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500 text-white border-0">
          <Plus className="w-4 h-4 mr-1.5" /> New reward
        </Button>
      </div>

      <Tabs defaultValue="rewards">
        <TabsList className="bg-white/[0.03] border border-white/10">
          <TabsTrigger value="rewards">Rewards ({rewards.length})</TabsTrigger>
          <TabsTrigger value="redemptions">Redemptions ({redemptions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="rewards" className="mt-6">
          {loading ? <div className="text-muted-foreground py-10 text-center">Loading…</div> :
            rewards.length === 0 ? <div className="text-muted-foreground py-10 text-center">No rewards yet. Create your first one!</div> :
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rewards.map(r => (
                <Card key={r.id} className="p-5 bg-white/[0.03] border-white/10 backdrop-blur">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="text-3xl">{r.emoji}</div>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Edit2 className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remove(r)}><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  </div>
                  <div className="font-semibold">{r.title}</div>
                  {r.description && <div className="text-sm text-muted-foreground line-clamp-2 mt-1">{r.description}</div>}
                  <div className="flex items-center gap-3 mt-3 text-sm">
                    <span className="flex items-center gap-1"><FeatherIcon size={16} /> <b>{r.cost}</b></span>
                    <span className="text-muted-foreground">·</span>
                    <span>{r.quantity_redeemed}/{r.quantity_total} redeemed</span>
                    {!r.is_active && <Badge variant="outline" className="ml-auto">Inactive</Badge>}
                  </div>
                </Card>
              ))}
            </div>}
        </TabsContent>

        <TabsContent value="redemptions" className="mt-6">
          <Card className="bg-white/[0.03] border-white/10 backdrop-blur overflow-hidden">
            {redemptions.length === 0 ? (
              <div className="p-10 text-center text-muted-foreground">No redemptions yet.</div>
            ) : (
              <div className="divide-y divide-white/10">
                {redemptions.map(r => (
                  <div key={r.id} className="p-4 flex items-center gap-4 flex-wrap">
                    <div className="text-2xl">{r.reward?.emoji || "🎁"}</div>
                    <div className="flex-1 min-w-[200px]">
                      <div className="font-medium">{r.reward?.title || "Reward"}</div>
                      <div className="text-sm text-muted-foreground">
                        {profiles[r.user_id] || "Unknown user"} · {new Date(r.created_at).toLocaleDateString()}
                      </div>
                      {r.swap_note && <div className="text-xs text-amber-300/80 mt-0.5">Note: {r.swap_note}</div>}
                    </div>
                    <div className="flex items-center gap-1 text-sm"><FeatherIcon size={14} /> {r.cost_at_redemption}</div>
                    {r.status === "swapped" ? (
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Swapped {r.swapped_at ? new Date(r.swapped_at).toLocaleDateString() : ""}
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-400/15 text-amber-300 border-amber-400/30 gap-1">
                        <Sparkles className="w-3 h-3" /> Owned
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="bg-background/95 backdrop-blur border-white/10 max-w-lg">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit reward" : "New reward"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="grid gap-3">
              <div>
                <Label>Title</Label>
                <Input value={editing.title || ""} onChange={e => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={editing.description || ""} onChange={e => setEditing({ ...editing, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Cost (feathers)</Label>
                  <Input type="number" min={1} value={editing.cost || 0} onChange={e => setEditing({ ...editing, cost: Number(e.target.value) })} />
                </div>
                <div>
                  <Label>Quantity available</Label>
                  <Input type="number" min={1} value={editing.quantity_total || 0} onChange={e => setEditing({ ...editing, quantity_total: Number(e.target.value) })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Emoji</Label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {EMOJIS.map(e => (
                      <button key={e} type="button" onClick={() => setEditing({ ...editing, emoji: e })}
                        className={`text-2xl w-10 h-10 rounded-lg border ${editing.emoji === e ? "border-primary bg-primary/10" : "border-white/10 bg-white/5"}`}>
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>Accent</Label>
                  <Select value={editing.accent} onValueChange={v => setEditing({ ...editing, accent: v })}>
                    <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ACCENTS.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                <Label>Active (visible in store)</Label>
                <Switch checked={editing.is_active ?? true} onCheckedChange={v => setEditing({ ...editing, is_active: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button onClick={save} className="bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500 text-white border-0">
              {editing?.id ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
