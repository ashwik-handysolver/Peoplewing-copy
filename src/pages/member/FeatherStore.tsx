import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { FeatherIcon } from "@/components/Feather";
import { cn } from "@/lib/utils";
import { Sparkles, ShoppingBag, Repeat, CheckCircle2, Lock } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface Reward {
  id: string;
  title: string;
  description: string | null;
  cost: number;
  quantity_total: number;
  quantity_redeemed: number;
  emoji: string | null;
  accent: string | null;
  is_active: boolean;
}
interface Redemption {
  id: string;
  reward_id: string;
  cost_at_redemption: number;
  status: "owned" | "swapped";
  swapped_at: string | null;
  swap_note: string | null;
  created_at: string;
  reward?: Reward;
}

const accentMap: Record<string, string> = {
  violet: "from-violet-500/25 via-fuchsia-500/15 to-transparent",
  amber: "from-amber-400/25 via-orange-500/15 to-transparent",
  emerald: "from-emerald-400/25 via-teal-500/15 to-transparent",
  sky: "from-sky-400/25 via-blue-500/15 to-transparent",
  rose: "from-rose-400/25 via-pink-500/15 to-transparent",
};

function RewardCard({
  reward, balance, onRedeem, redeeming,
}: { reward: Reward; balance: number; onRedeem: (r: Reward) => void; redeeming: boolean }) {
  const left = Math.max(0, reward.quantity_total - reward.quantity_redeemed);
  const affordable = balance >= reward.cost;
  const inStock = left > 0 && reward.is_active;
  const gradient = accentMap[reward.accent || "violet"] || accentMap.violet;

  return (
    <div className={cn(
      "group relative overflow-hidden rounded-2xl border border-white/10",
      "bg-white/[0.03] backdrop-blur-xl shadow-[0_8px_40px_-12px_rgba(0,0,0,0.6)]",
      "transition-all duration-500 hover:-translate-y-1 hover:border-white/20",
      "hover:shadow-[0_20px_60px_-15px_hsl(var(--primary)/0.35)]"
    )}>
      <div className={cn("absolute inset-0 bg-gradient-to-br opacity-80 pointer-events-none", gradient)} />
      <div className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-white/5 blur-3xl pointer-events-none opacity-70 group-hover:opacity-100 transition-opacity" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />

      <div className="relative p-6 flex flex-col gap-4 min-h-[260px]">
        <div className="flex items-start justify-between gap-3">
          <div className="text-4xl drop-shadow-lg">{reward.emoji || "🎁"}</div>
          <Badge variant="outline" className="bg-white/5 backdrop-blur border-white/15 text-xs">
            {left} left
          </Badge>
        </div>

        <div className="flex-1">
          <h3 className="font-display text-lg font-semibold leading-tight">{reward.title}</h3>
          {reward.description && (
            <p className="text-sm text-muted-foreground mt-1.5 line-clamp-3">{reward.description}</p>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            <FeatherIcon size={20} />
            <span className="font-semibold tabular-nums text-lg">{reward.cost}</span>
          </div>
          <Button
            size="sm"
            disabled={!affordable || !inStock || redeeming}
            onClick={() => onRedeem(reward)}
            className={cn(
              "gap-1.5 rounded-full transition-all",
              affordable && inStock
                ? "bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500 hover:brightness-110 text-white border-0 shadow-lg shadow-primary/30"
                : ""
            )}
          >
            {!inStock ? <><Lock className="w-3.5 h-3.5" /> Sold out</>
              : !affordable ? <><Lock className="w-3.5 h-3.5" /> Need {reward.cost - balance} more</>
              : <><Sparkles className="w-3.5 h-3.5" /> Redeem</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

function OwnedCard({ r, onSwap }: { r: Redemption; onSwap: (r: Redemption) => void }) {
  const gradient = accentMap[r.reward?.accent || "violet"] || accentMap.violet;
  const swapped = r.status === "swapped";
  return (
    <div className={cn(
      "relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl",
      swapped && "opacity-70"
    )}>
      <div className={cn("absolute inset-0 bg-gradient-to-br opacity-70 pointer-events-none", gradient)} />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
      <div className="relative p-5 flex flex-col gap-3 min-h-[200px]">
        <div className="flex items-start justify-between">
          <div className="text-3xl">{r.reward?.emoji || "🎁"}</div>
          {swapped ? (
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 gap-1">
              <CheckCircle2 className="w-3 h-3" /> Swapped
            </Badge>
          ) : (
            <Badge className="bg-amber-400/15 text-amber-300 border-amber-400/30">Ready</Badge>
          )}
        </div>
        <div className="flex-1">
          <div className="font-display font-semibold">{r.reward?.title}</div>
          <div className="text-xs text-muted-foreground mt-1">
            Redeemed {new Date(r.created_at).toLocaleDateString()}
          </div>
          {swapped && r.swapped_at && (
            <div className="text-xs text-emerald-300/80 mt-0.5">
              Swapped {new Date(r.swapped_at).toLocaleDateString()}
            </div>
          )}
        </div>
        {!swapped && (
          <Button
            size="sm"
            variant="secondary"
            className="gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15"
            onClick={() => onSwap(r)}
          >
            <Repeat className="w-3.5 h-3.5" /> Swap now
          </Button>
        )}
      </div>
    </div>
  );
}

export default function FeatherStore() {
  const { user } = useAuth();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [balance, setBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [swapTarget, setSwapTarget] = useState<Redemption | null>(null);
  const [swapNote, setSwapNote] = useState("");

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const [rw, rd, bal] = await Promise.all([
      (supabase as any).from("feather_rewards").select("*").eq("is_active", true).order("created_at", { ascending: false }),
      (supabase as any).from("feather_redemptions").select("*, reward:feather_rewards(*)").eq("user_id", user.id).order("created_at", { ascending: false }),
      (supabase as any).rpc("get_feather_balance", { _user_id: user.id }),
    ]);
    setRewards(rw.data || []);
    setRedemptions(rd.data || []);
    setBalance(bal.data ?? 0);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user?.id]);

  const owned = useMemo(() => redemptions.filter(r => r.status === "owned"), [redemptions]);
  const swapped = useMemo(() => redemptions.filter(r => r.status === "swapped"), [redemptions]);

  const redeem = async (r: Reward) => {
    if (!user) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc("redeem_feather_reward", { _reward_id: r.id });
    setBusy(false);
    if (error) return toast.error(error.message || "Could not redeem");
    toast.success(`🪶 "${r.title}" is yours! Find it in My Rewards.`);
    load();
  };

  const confirmSwap = async () => {
    if (!swapTarget) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc("swap_feather_redemption", {
      _redemption_id: swapTarget.id,
      _note: swapNote || null,
    });
    setBusy(false);
    if (error) return toast.error(error.message || "Swap failed");
    toast.success("Swapped! Admins have been notified.");
    setSwapTarget(null);
    setSwapNote("");
    load();
  };

  return (
    <div className="relative">
      {/* Ambient background */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 left-1/4 w-[500px] h-[500px] rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute -top-20 right-1/4 w-[400px] h-[400px] rounded-full bg-amber-400/10 blur-3xl" />
      </div>

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <FeatherIcon size={32} />
          <h1 className="font-display text-3xl md:text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-amber-300 via-pink-300 to-violet-300">
            Feather Store
          </h1>
        </div>
        <p className="text-muted-foreground">Turn your feathers into real rewards. Redeem, treasure, swap when you're ready.</p>
      </div>

      <Card className="mb-6 p-5 border-white/10 bg-white/[0.03] backdrop-blur-xl relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-amber-400/10 via-pink-500/10 to-violet-500/10 pointer-events-none" />
        <div className="relative flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Your balance</div>
            <div className="flex items-center gap-2 mt-1">
              <FeatherIcon size={28} />
              <span className="font-display text-3xl font-bold tabular-nums">{balance.toLocaleString()}</span>
              <span className="text-muted-foreground">feathers</span>
            </div>
          </div>
          <div className="text-right text-sm text-muted-foreground">
            <div>{owned.length} ready to swap</div>
            <div>{swapped.length} redeemed lifetime</div>
          </div>
        </div>
      </Card>

      <Tabs defaultValue="store" className="w-full">
        <TabsList className="bg-white/[0.03] border border-white/10 backdrop-blur">
          <TabsTrigger value="store" className="gap-1.5"><ShoppingBag className="w-4 h-4" /> Store</TabsTrigger>
          <TabsTrigger value="mine" className="gap-1.5"><Sparkles className="w-4 h-4" /> My Rewards {owned.length > 0 && `(${owned.length})`}</TabsTrigger>
          <TabsTrigger value="swapped" className="gap-1.5"><Repeat className="w-4 h-4" /> Swapped</TabsTrigger>
        </TabsList>

        <TabsContent value="store" className="mt-6">
          {loading ? (
            <div className="text-center py-16 text-muted-foreground">Loading rewards…</div>
          ) : rewards.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">No rewards available yet. Check back soon! ✨</div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rewards.map(r => (
                <RewardCard key={r.id} reward={r} balance={balance} onRedeem={redeem} redeeming={busy} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="mine" className="mt-6">
          {owned.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">No redeemed rewards yet. Redeem one from the Store!</div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {owned.map(r => <OwnedCard key={r.id} r={r} onSwap={setSwapTarget} />)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="swapped" className="mt-6">
          {swapped.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">No swaps yet.</div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {swapped.map(r => <OwnedCard key={r.id} r={r} onSwap={() => {}} />)}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!swapTarget} onOpenChange={(o) => !o && setSwapTarget(null)}>
        <DialogContent className="bg-background/95 backdrop-blur border-white/10">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Repeat className="w-5 h-5" /> Swap "{swapTarget?.reward?.title}"?
            </DialogTitle>
            <DialogDescription>
              Admins will be notified to fulfil this reward. Add an optional note (e.g. preferred date).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Optional note for admin…"
            value={swapNote}
            onChange={(e) => setSwapNote(e.target.value)}
            className="bg-white/5 border-white/10"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSwapTarget(null)}>Cancel</Button>
            <Button disabled={busy} onClick={confirmSwap}
              className="bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500 text-white border-0">
              <Sparkles className="w-4 h-4 mr-1.5" /> Confirm swap
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
