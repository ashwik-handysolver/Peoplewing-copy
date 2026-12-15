import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Clock, Info, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getWorkTimeConfig, invalidateOrgCache } from "@/lib/orgDataCache";

interface WorkTimeSettings {
  id: string;
  shift_start: string;
  shift_end: string;
  first_half_end: string;
  second_half_start: string;
  grace_period_minutes: number;
  early_departure_minutes: number;
  half_day_threshold_minutes: number;
  overtime_after_minutes: number;
}

function formatTime12(time24: string) {
  const [h, m] = time24.split(":");
  const hour = parseInt(h);
  const ampm = hour >= 12 ? "PM" : "AM";
  const display = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${String(display).padStart(2, "0")}:${m} ${ampm}`;
}

export default function WorkTimeConfig() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<WorkTimeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    const data = await getWorkTimeConfig<WorkTimeSettings>();
    if (data) setSettings(data as WorkTimeSettings);
    setLoading(false);
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    const { error } = await supabase
      .from("work_time_config")
      .update({
        shift_start: settings.shift_start,
        shift_end: settings.shift_end,
        first_half_end: settings.first_half_end,
        second_half_start: settings.second_half_start,
        grace_period_minutes: settings.grace_period_minutes,
        early_departure_minutes: settings.early_departure_minutes,
        half_day_threshold_minutes: settings.half_day_threshold_minutes,
        overtime_after_minutes: settings.overtime_after_minutes,
        updated_at: new Date().toISOString(),
      } as any)
      .eq("id", settings.id);
    setSaving(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      invalidateOrgCache("work_time");
      toast({ title: "Saved", description: "Work time configuration updated." });
    }
  };

  const update = (field: keyof WorkTimeSettings, value: string | number) => {
    if (!settings) return;
    setSettings({ ...settings, [field]: value });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!settings) return <p className="text-muted-foreground">No configuration found.</p>;

  const statusCards = [
    { label: "On Time", desc: `Clock in by ${formatTime12(settings.shift_start)} + ${settings.grace_period_minutes}m`, color: "text-green-400", border: "border-green-400/30", bg: "bg-green-400/5" },
    { label: "Late", desc: "Clock in after grace period", color: "text-yellow-400", border: "border-yellow-400/30", bg: "bg-yellow-400/5" },
    { label: "Half Day", desc: `Worked < ${Math.floor(settings.half_day_threshold_minutes / 60)}h`, color: "text-red-400", border: "border-red-400/30", bg: "bg-red-400/5" },
    { label: "Early Departure", desc: `Left ${Math.floor(settings.early_departure_minutes / 60)}h+ early`, color: "text-orange-400", border: "border-orange-400/30", bg: "bg-orange-400/5" },
    { label: "Overtime", desc: `Stayed ${settings.overtime_after_minutes}m+ extra`, color: "text-purple-400", border: "border-purple-400/30", bg: "bg-purple-400/5" },
    { label: "Present", desc: "Normal working day", color: "text-emerald-400", border: "border-emerald-400/30", bg: "bg-emerald-400/5" },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-display text-foreground">Work Time Configuration</h1>
          <p className="text-sm text-muted-foreground mt-1">Configure shift timings, rules and attendance thresholds</p>
        </div>
        <Button onClick={handleSave} disabled={saving} className="gradient-primary text-primary-foreground gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      {/* Shift Timings */}
      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-foreground">
          <Clock className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold font-display">Shift Timings</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Shift Start Time</label>
            <Input
              type="time"
              value={settings.shift_start}
              onChange={(e) => update("shift_start", e.target.value)}
              className="bg-background/50 border-border/50 h-12 text-base"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Shift End Time</label>
            <Input
              type="time"
              value={settings.shift_end}
              onChange={(e) => update("shift_end", e.target.value)}
              className="bg-background/50 border-border/50 h-12 text-base"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">First Half Ends At</label>
            <Input
              type="time"
              value={settings.first_half_end}
              onChange={(e) => update("first_half_end", e.target.value)}
              className="bg-background/50 border-border/50 h-12 text-base"
            />
            <p className="text-xs text-muted-foreground">Used for first-half leave cutoff</p>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Second Half Starts At</label>
            <Input
              type="time"
              value={settings.second_half_start}
              onChange={(e) => update("second_half_start", e.target.value)}
              className="bg-background/50 border-border/50 h-12 text-base"
            />
            <p className="text-xs text-muted-foreground">Used for second-half leave cutoff</p>
          </div>
        </div>
      </div>

      {/* Rules & Thresholds */}
      <div className="liquid-glass rounded-2xl p-6 space-y-6">
        <div className="flex items-center gap-2 text-foreground">
          <Info className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold font-display">Rules & Thresholds</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ThresholdField
            label="Grace Period (minutes)"
            value={settings.grace_period_minutes}
            onChange={(v) => update("grace_period_minutes", v)}
            helpText={`Members clocking in within ${settings.grace_period_minutes}m after shift start are marked`}
            badge="On Time"
            badgeColor="bg-green-500"
          />
          <ThresholdField
            label="Early Departure (minutes before shift end)"
            value={settings.early_departure_minutes}
            onChange={(v) => update("early_departure_minutes", v)}
            helpText={`Clocking out ${Math.floor(settings.early_departure_minutes / 60)}h+ before shift end is marked`}
            badge="Early Departure"
            badgeColor="bg-orange-500"
          />
          <ThresholdField
            label="Half Day Threshold (minutes worked)"
            value={settings.half_day_threshold_minutes}
            onChange={(v) => update("half_day_threshold_minutes", v)}
            helpText={`Working less than ${Math.floor(settings.half_day_threshold_minutes / 60)}h marks as`}
            badge="Half Day"
            badgeColor="bg-red-500"
          />
          <ThresholdField
            label="Overtime After (minutes past shift end)"
            value={settings.overtime_after_minutes}
            onChange={(v) => update("overtime_after_minutes", v)}
            helpText={`Working ${settings.overtime_after_minutes}m+ beyond shift end is marked`}
            badge="Overtime"
            badgeColor="bg-purple-500"
          />
        </div>
      </div>

      {/* Status Preview */}
      <div className="liquid-glass rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-semibold font-display text-foreground">Status Preview</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {statusCards.map((s) => (
            <div key={s.label} className={`rounded-xl border ${s.border} ${s.bg} p-4 text-center space-y-1`}>
              <p className={`font-semibold ${s.color}`}>{s.label}</p>
              <p className="text-xs text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ThresholdField({
  label, value, onChange, helpText, badge, badgeColor,
}: {
  label: string; value: number; onChange: (v: number) => void;
  helpText: string; badge: string; badgeColor: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground">{label}</label>
      <Input
        type="number"
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value) || 0)}
        className="bg-background/50 border-border/50 h-12 text-base"
      />
      <p className="text-xs text-muted-foreground">
        {helpText}{" "}
        <span className={`inline-block ${badgeColor} text-white text-[10px] px-2 py-0.5 rounded-full font-medium`}>
          {badge}
        </span>
      </p>
    </div>
  );
}
