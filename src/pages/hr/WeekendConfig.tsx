import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { SlidersHorizontal, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getWorkTimeConfig, invalidateOrgCache } from "@/lib/orgDataCache";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function WeekendConfig() {
  const { toast } = useToast();
  const [offDays, setOffDays] = useState<string[]>(["sunday", "saturday"]);
  const [configId, setConfigId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      const data = await getWorkTimeConfig<{ id: string; off_days: string[] }>("id, off_days");
      if (data) {
        setConfigId(data.id);
        setOffDays((data as any).off_days || []);
      }
      setLoading(false);
    };
    fetch();
  }, []);

  const toggle = (day: string) => {
    const lower = day.toLowerCase();
    setOffDays((prev) =>
      prev.includes(lower) ? prev.filter((d) => d !== lower) : [...prev, lower]
    );
  };

  const handleSave = async () => {
    if (!configId) return;
    setSaving(true);
    const { error } = await supabase
      .from("work_time_config")
      .update({ off_days: offDays, updated_at: new Date().toISOString() } as any)
      .eq("id", configId);
    setSaving(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      invalidateOrgCache("work_time");
      toast({ title: "Saved", description: "Weekend configuration updated." });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const currentOff = DAYS.filter((d) => offDays.includes(d.toLowerCase()));

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-display text-foreground">Weekend Configuration</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Select which days of the week are off days for your organization. These days will be excluded from attendance and leave calculations.
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving} className="gradient-primary text-primary-foreground gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <div className="liquid-glass rounded-2xl p-6 space-y-1">
        <div className="flex items-center gap-2 mb-4 text-foreground">
          <SlidersHorizontal className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold font-display">Weekend Configuration</h2>
        </div>

        <div className="space-y-0 divide-y divide-border/40">
          {DAYS.map((day) => {
            const isOff = offDays.includes(day.toLowerCase());
            return (
              <div key={day} className="flex items-center justify-between py-4">
                <span className="text-sm font-medium text-foreground">{day}</span>
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-medium ${isOff ? "text-red-400" : "text-muted-foreground"}`}>
                    {isOff ? "Off" : "Working"}
                  </span>
                  <Switch checked={isOff} onCheckedChange={() => toggle(day)} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-border/40">
          <p className="text-xs text-muted-foreground">
            <span className="text-primary font-medium">Current off days:</span>{" "}
            {currentOff.length > 0 ? currentOff.join(", ") : "None"}
          </p>
        </div>
      </div>
    </div>
  );
}
