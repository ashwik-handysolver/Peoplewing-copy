import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { Award, Plus, Trash2, Save, RotateCcw, Scale } from "lucide-react";
import { DEFAULT_BANDS, gradientBg, invalidateGradeBands, type GradeBand } from "@/lib/reportCard";
import { FeatherIcon } from "@/components/Feather";
import { useFeathersEnabled } from "@/hooks/useFeathers";

type Row = GradeBand & { _isNew?: boolean; _dirty?: boolean };

export default function GradingScale() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { enabled: feathersEnabled, setEnabled: setFeathersEnabled } = useFeathersEnabled();

  const toggleFeathers = async (next: boolean) => {
    setFeathersEnabled(next);
    const { error } = await supabase.from("app_settings" as any).upsert({ key: "feathers_enabled", value: next as any });
    if (error) {
      setFeathersEnabled(!next);
      toast({ title: "Failed to update", description: error.message, variant: "destructive" });
    } else {
      toast({ title: next ? "Feathers enabled 🪶" : "Feathers disabled" });
    }
  };

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("kpi_grade_bands" as any).select("*").order("sort_order");
    setRows((data as any) || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const update = (i: number, patch: Partial<Row>) =>
    setRows(rs => rs.map((r, idx) => idx === i ? { ...r, ...patch, _dirty: true } : r));

  const addRow = () => setRows(rs => [...rs, {
    grade: "New", label: "New band", min_score: 0,
    tone_from: "#64748b", tone_to: "#475569", text_color: "#94a3b8",
    sort_order: (rs[rs.length - 1]?.sort_order || 0) + 1, points: 0, _isNew: true, _dirty: true,
  }]);

  const removeRow = async (i: number) => {
    const r = rows[i];
    if (r.id && !r._isNew) {
      const { error } = await supabase.from("kpi_grade_bands" as any).delete().eq("id", r.id);
      if (error) return toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    }
    setRows(rs => rs.filter((_, idx) => idx !== i));
    invalidateGradeBands();
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const r of rows) {
        if (!r._dirty) continue;
        const payload = {
          grade: r.grade, label: r.label, min_score: Number(r.min_score) || 0,
          tone_from: r.tone_from, tone_to: r.tone_to, text_color: r.text_color,
          sort_order: Number(r.sort_order) || 0,
          points: Math.max(0, Math.round(Number(r.points) || 0)),
        };
        if (r._isNew || !r.id) {
          const { error } = await supabase.from("kpi_grade_bands" as any).insert(payload);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("kpi_grade_bands" as any).update(payload).eq("id", r.id);
          if (error) throw error;
        }
      }
      invalidateGradeBands();
      toast({ title: "Grading scale saved" });
      await load();
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const resetDefaults = async () => {
    if (!confirm("Reset to default A+/A/B/C/D bands? This will delete all current bands.")) return;
    setSaving(true);
    try {
      await supabase.from("kpi_grade_bands" as any).delete().neq("id", "00000000-0000-0000-0000-000000000000");
      const { error } = await supabase.from("kpi_grade_bands" as any).insert(DEFAULT_BANDS.map(b => ({ ...b })));
      if (error) throw error;
      invalidateGradeBands();
      await load();
      toast({ title: "Reset to defaults" });
    } catch (e: any) {
      toast({ title: "Reset failed", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-bold flex items-center gap-2"><Scale className="h-7 w-7 text-primary" />Grading Scale</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure the grade bands (A+, A, B…) applied to every report card. A band is awarded when the user's overall score is greater than or equal to its minimum.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={resetDefaults} disabled={saving}><RotateCcw className="h-4 w-4 mr-1" />Defaults</Button>
          <Button size="sm" onClick={saveAll} disabled={saving || !rows.some(r => r._dirty)}><Save className="h-4 w-4 mr-1" />Save</Button>
        </div>
      </div>

      {/* Feathers toggle banner */}
      <Card className="overflow-hidden border-primary/30 bg-gradient-to-r from-amber-500/10 via-pink-500/10 to-violet-500/10">
        <CardContent className="p-5 flex flex-wrap items-center gap-4 justify-between">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-background/60 grid place-items-center shadow-inner">
              <FeatherIcon size={28} />
            </div>
            <div>
              <h3 className="font-display font-semibold text-base flex items-center gap-2">
                Feathers — Points System
                <span className="text-[10px] uppercase tracking-widest text-primary/80 px-2 py-0.5 rounded-full bg-primary/10">New</span>
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mt-0.5">
                When enabled, each published report card awards Feathers to the user based on their grade. Feathers stack across cycles and motivate consistent performance.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-xs font-medium ${feathersEnabled ? "text-primary" : "text-muted-foreground"}`}>
              {feathersEnabled ? "Enabled" : "Disabled"}
            </span>
            <Switch checked={feathersEnabled} onCheckedChange={toggleFeathers} />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="h-40 grid place-items-center"><div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" /></div>
      ) : (
        <div className="space-y-3">
          {rows.map((r, i) => (
            <Card key={r.id || `new-${i}`} className="overflow-hidden">
              <div className="h-1.5" style={gradientBg({ grade: r.grade, label: r.label, from: r.tone_from, to: r.tone_to, text: r.text_color })} />
              <CardContent className="p-4 grid grid-cols-2 md:grid-cols-12 gap-3 items-end">
                <div className="col-span-1 md:col-span-2">
                  <Label className="text-xs">Grade</Label>
                  <Input value={r.grade} onChange={e => update(i, { grade: e.target.value })} />
                </div>
                <div className="col-span-2 md:col-span-2">
                  <Label className="text-xs">Label</Label>
                  <Input value={r.label} onChange={e => update(i, { label: e.target.value })} />
                </div>
                <div className="col-span-1 md:col-span-2">
                  <Label className="text-xs">Min score (/10)</Label>
                  <Input type="number" step="0.1" min={0} max={10} value={r.min_score}
                    onChange={e => update(i, { min_score: Number(e.target.value) })} />
                </div>
                {feathersEnabled && (
                  <div className="col-span-1 md:col-span-1">
                    <Label className="text-xs flex items-center gap-1"><FeatherIcon size={12} animate={false} />Pts</Label>
                    <Input type="number" min={0} step={1} value={r.points ?? 0}
                      onChange={e => update(i, { points: Number(e.target.value) })} />
                  </div>
                )}
                <ColorField label="From" value={r.tone_from} onChange={v => update(i, { tone_from: v })} />
                <ColorField label="To" value={r.tone_to} onChange={v => update(i, { tone_to: v })} />
                <ColorField label="Text" value={r.text_color} onChange={v => update(i, { text_color: v })} />
                <div className="col-span-2 md:col-span-1 flex md:justify-end">
                  <Button variant="ghost" size="icon" onClick={() => removeRow(i)} className="text-destructive hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}

          <Button variant="outline" onClick={addRow}><Plus className="h-4 w-4 mr-1" />Add Band</Button>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Preview</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[...rows].sort((a, b) => b.min_score - a.min_score).map((r, i) => (
            <span key={i} className="inline-flex items-center gap-2 rounded-full text-white text-sm font-semibold px-4 py-1.5"
              style={gradientBg({ grade: r.grade, label: r.label, from: r.tone_from, to: r.tone_to, text: r.text_color })}>
              {r.grade} · {r.label} <span className="opacity-80 font-normal">≥ {r.min_score}</span>
              {feathersEnabled && (r.points ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-xs bg-white/20 rounded-full px-2 py-0.5">
                  <FeatherIcon size={11} animate={false} />{r.points}
                </span>
              )}
            </span>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="col-span-1 md:col-span-1">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={e => onChange(e.target.value)} className="h-9 w-9 rounded-md border border-border bg-transparent cursor-pointer" />
        <Input value={value} onChange={e => onChange(e.target.value)} className="h-9 text-xs" />
      </div>
    </div>
  );
}
