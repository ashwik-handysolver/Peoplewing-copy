import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { ENERGY_META, ENERGY_ORDER, EnergyMood, todayDateString } from "@/lib/energy";
import { broadcastEnergyChange } from "@/hooks/useTodayEnergy";
import { cn } from "@/lib/utils";
import { Sparkles } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSelected?: (mood: EnergyMood) => void;
}

export default function EnergyPickerModal({ open, onOpenChange, onSelected }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState<EnergyMood | null>(null);

  const pick = async (mood: EnergyMood) => {
    if (!user || saving) return;
    setSaving(mood);
    const { error } = await supabase
      .from("daily_energy" as any)
      .upsert(
        { user_id: user.id, energy_date: todayDateString(), mood },
        { onConflict: "user_id,energy_date" }
      );
    setSaving(null);
    if (error) {
      toast({ title: "Couldn't save energy", description: error.message, variant: "destructive" });
      return;
    }
    onSelected?.(mood);
    broadcastEnergyChange(mood);
    toast({
      title: `${ENERGY_META[mood].emoji} ${ENERGY_META[mood].label}`,
      description: ENERGY_META[mood].tagline,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className="sm:max-w-lg overflow-hidden [&>button[class*='absolute']]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="text-center sm:text-center">
          <div className="mx-auto h-12 w-12 rounded-full gradient-primary flex items-center justify-center shadow-lg shadow-primary/30 mb-2">
            <Sparkles className="h-6 w-6 text-primary-foreground" />
          </div>
          <DialogTitle className="text-xl font-display text-center">How's your energy today?</DialogTitle>
          <DialogDescription className="text-center">
            Pick a vibe — your team will see it on Team Focus.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 pt-2">
          {ENERGY_ORDER.map((m, i) => {
            const meta = ENERGY_META[m];
            const isSaving = saving === m;
            return (
              <button
                key={m}
                disabled={!!saving}
                onClick={() => pick(m)}
                style={{ animationDelay: `${i * 60}ms` }}
                className={cn(
                  "group relative rounded-2xl p-4 text-left transition-all duration-300",
                  "bg-card/60 border border-border/60 hover:border-transparent",
                  "hover:scale-[1.03] hover:shadow-xl active:scale-[0.98]",
                  "animate-fade-in disabled:opacity-60 disabled:hover:scale-100",
                  "overflow-hidden"
                )}
              >
                {/* Mood tint */}
                <div
                  className={cn(
                    "absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500",
                    meta.tint
                  )}
                />
                {/* Glow ring on hover */}
                <div
                  className="absolute -inset-px rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ boxShadow: `0 0 24px ${meta.ring}55, inset 0 0 0 1px ${meta.ring}66` }}
                />
                <div className="relative flex items-start gap-3">
                  <div
                    className={cn(
                      "h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center text-3xl",
                      "bg-background/60 border border-border/40",
                      meta.emojiAnim
                    )}
                    style={{ boxShadow: `0 0 18px ${meta.ring}33` }}
                  >
                    {meta.emoji}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-semibold text-foreground">{meta.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{meta.tagline}</p>
                  </div>
                </div>
                {isSaving && (
                  <div className="absolute inset-0 bg-background/40 backdrop-blur-sm flex items-center justify-center">
                    <div className="h-5 w-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
