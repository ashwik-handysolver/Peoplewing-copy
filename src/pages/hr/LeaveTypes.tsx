import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Plus, Pencil, Trash2, Save, X, CalendarClock, Repeat, Shield, Scale, TrendingUp } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAllLeaveTypes, invalidateOrgCache } from "@/lib/orgDataCache";

type Frequency = "monthly" | "quarterly" | "half_yearly" | "yearly";
type Distribution = "fixed" | "pro_rata";
type TenureTier = { min_years: number; days: number };

interface LeaveType {
  id: string;
  name: string;
  color: string;
  max_days: number;
  description: string | null;
  is_active: boolean;
  is_paid: boolean;
  accrual_frequency: Frequency;
  carry_forward: boolean;
  available_in_probation: boolean;
  distribution: Distribution;
  tenure_tiers: TenureTier[] | null;
}

const FREQ_LABEL: Record<Frequency, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-Yearly",
  yearly: "Yearly",
};

const defaultForm = {
  name: "",
  color: "#8B5CF6",
  max_days: 20,
  description: "",
  is_paid: true,
  accrual_frequency: "yearly" as Frequency,
  carry_forward: false,
  available_in_probation: true,
  distribution: "fixed" as Distribution,
  tenure_tiers: [] as TenureTier[],
};


export default function LeaveTypes() {
  const { toast } = useToast();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LeaveType | null>(null);
  const [form, setForm] = useState(defaultForm);

  useEffect(() => { fetchTypes(); }, []);

  const fetchTypes = async () => {
    const data = await getAllLeaveTypes();
    setTypes((data || []) as LeaveType[]);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(defaultForm);
    setDialogOpen(true);
  };

  const openEdit = (t: LeaveType) => {
    setEditing(t);
    setForm({
      name: t.name,
      color: t.color,
      max_days: t.max_days,
      description: t.description || "",
      is_paid: t.is_paid !== false,
      accrual_frequency: t.accrual_frequency || "yearly",
      carry_forward: !!t.carry_forward,
      available_in_probation: t.available_in_probation ?? true,
      distribution: t.distribution || "fixed",
      tenure_tiers: Array.isArray(t.tenure_tiers) ? t.tenure_tiers : [],
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    const sortedTiers = [...form.tenure_tiers]
      .filter((t) => Number.isFinite(t.min_years) && Number.isFinite(t.days))
      .sort((a, b) => a.min_years - b.min_years);
    const payload = {
      name: form.name,
      color: form.color,
      max_days: form.is_paid ? form.max_days : 0,
      description: form.description || null,
      is_paid: form.is_paid,
      accrual_frequency: form.accrual_frequency,
      carry_forward: form.is_paid ? form.carry_forward : false,
      available_in_probation: form.available_in_probation,
      distribution: form.distribution,
      tenure_tiers: form.is_paid ? sortedTiers : [],
    };


    if (editing) {
      const { error } = await (supabase as any).from("leave_types").update(payload).eq("id", editing.id);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      invalidateOrgCache("leave_types");
      toast({ title: "Updated", description: "Leave type updated" });
    } else {
      const { error } = await (supabase as any).from("leave_types").insert(payload);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      invalidateOrgCache("leave_types");
      toast({ title: "Created", description: "Leave type created" });
    }
    setDialogOpen(false);
    fetchTypes();
  };

  const handleDelete = async (id: string) => {
    const { error } = await (supabase as any).from("leave_types").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    invalidateOrgCache("leave_types");
    toast({ title: "Deleted", description: "Leave type deleted" });
    fetchTypes();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-display font-bold text-foreground">Leave Types</h1>
        <Button onClick={openCreate} className="gradient-primary text-primary-foreground rounded-xl px-5">
          <Plus className="h-4 w-4 mr-1.5" /> New Type
        </Button>
      </div>

      {types.length === 0 ? (
        <p className="text-sm text-muted-foreground">No leave types configured.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {types.map((t) => (
            <div key={t.id} className="liquid-glass rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-5 h-5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{t.name}</p>
                    <p className="text-xs text-muted-foreground">{t.is_paid === false ? "Unpaid · no balance limit" : `${t.max_days} days/year`}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => openEdit(t)} className="text-muted-foreground hover:text-foreground transition-colors">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => handleDelete(t.id)} className="text-destructive hover:text-destructive/80 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${t.is_paid === false ? "bg-warning/15 text-warning" : "bg-success/15 text-success"}`}>
                  {t.is_paid === false ? "Unpaid leave" : "Paid leave"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2 py-0.5 text-muted-foreground">
                  <CalendarClock className="h-3 w-3" /> {FREQ_LABEL[t.accrual_frequency || "yearly"]}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2 py-0.5 text-muted-foreground">
                  <Scale className="h-3 w-3" /> {t.distribution === "pro_rata" ? "Pro-rata" : "Fixed"}
                </span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${t.carry_forward ? "bg-emerald-500/15 text-emerald-400" : "bg-muted/40 text-muted-foreground"}`}>
                  <Repeat className="h-3 w-3" /> {t.carry_forward ? "Carry-forward" : "No carry"}
                </span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${t.available_in_probation ? "bg-sky-500/15 text-sky-400" : "bg-amber-500/15 text-amber-400"}`}>
                  <Shield className="h-3 w-3" /> {t.available_in_probation ? "In probation" : "Post-probation"}
                </span>
                {Array.isArray(t.tenure_tiers) && t.tenure_tiers.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-violet-300">
                    <TrendingUp className="h-3 w-3" /> {t.tenure_tiers.length} tenure tier{t.tenure_tiers.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              {Array.isArray(t.tenure_tiers) && t.tenure_tiers.length > 0 && (
                <div className="rounded-lg bg-muted/20 border border-border/40 p-2.5 space-y-1">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Tenure-based allocation</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[...t.tenure_tiers].sort((a,b)=>a.min_years-b.min_years).map((tier, i) => (
                      <span key={i} className="text-[11px] rounded-md bg-background/60 px-2 py-0.5 text-foreground/80">
                        ≥ {tier.min_years}y → <span className="font-semibold">{tier.days}d</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Leave Type" : "New Leave Type"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Annual Leave"
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="h-9 w-12 rounded border border-border bg-transparent cursor-pointer"
                  />
                  <span className="text-xs text-muted-foreground">{form.color}</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Max Days / Year</label>
                <input
                  type="number"
                  disabled={!form.is_paid}
                  value={form.max_days}
                  onChange={(e) => setForm({ ...form, max_days: parseInt(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Assignment Frequency</label>
                <Select
                  value={form.accrual_frequency}
                  onValueChange={(v) => setForm({ ...form, accrual_frequency: v as Frequency })}
                >
                  <SelectTrigger className="h-10 bg-muted/30"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="half_yearly">Half-Yearly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Distribution</label>
                <Select
                  value={form.distribution}
                  onValueChange={(v) => setForm({ ...form, distribution: v as Distribution })}
                >
                  <SelectTrigger className="h-10 bg-muted/30"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Fixed</SelectItem>
                    <SelectItem value="pro_rata">Pro-rata</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 divide-y divide-border/60">
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Paid Leave</p>
                  <p className="text-xs text-muted-foreground">Turn off for LWP. Approved days will reduce payroll and use no leave balance.</p>
                </div>
                <Switch
                  checked={form.is_paid}
                  onCheckedChange={(v) => setForm({ ...form, is_paid: v, ...(v ? {} : { max_days: 0, carry_forward: false }) })}
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Carry Forward</p>
                  <p className="text-xs text-muted-foreground">Unused balance rolls over to the next period.</p>
                </div>
                <Switch
                  checked={form.carry_forward}
                  disabled={!form.is_paid}
                  onCheckedChange={(v) => setForm({ ...form, carry_forward: v })}
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Available in Probation</p>
                  <p className="text-xs text-muted-foreground">Allow employees on probation to use this leave.</p>
                </div>
                <Switch
                  checked={form.available_in_probation}
                  onCheckedChange={(v) => setForm({ ...form, available_in_probation: v })}
                />
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5 text-violet-400" /> Tenure-Based Allocation
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Override "Max Days / Year" based on completed years. Highest matching tier applies; below the lowest tier, the base value is used.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setForm({ ...form, tenure_tiers: [...form.tenure_tiers, { min_years: 1, days: form.max_days }] })}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Tier
                </Button>
              </div>
              {form.tenure_tiers.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No tiers configured. All users get {form.max_days} days.</p>
              ) : (
                <div className="space-y-2">
                  {form.tenure_tiers.map((tier, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                      <div>
                        <label className="text-[10px] text-muted-foreground">After (years)</label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={tier.min_years}
                          onChange={(e) => {
                            const next = [...form.tenure_tiers];
                            next[idx] = { ...next[idx], min_years: parseFloat(e.target.value) || 0 };
                            setForm({ ...form, tenure_tiers: next });
                          }}
                          className="w-full rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-muted-foreground">Days granted</label>
                        <input
                          type="number"
                          min={0}
                          value={tier.days}
                          onChange={(e) => {
                            const next = [...form.tenure_tiers];
                            next[idx] = { ...next[idx], days: parseInt(e.target.value) || 0 };
                            setForm({ ...form, tenure_tiers: next });
                          }}
                          className="w-full rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, tenure_tiers: form.tenure_tiers.filter((_, i) => i !== idx) })}
                        className="mt-4 text-destructive hover:text-destructive/80"
                        aria-label="Remove tier"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>


            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Description</label>

              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional description"
                className="w-full rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <Button onClick={handleSave} className="gradient-primary text-primary-foreground flex-1">
                <Save className="h-3.5 w-3.5 mr-1.5" /> {editing ? "Save" : "Create"}
              </Button>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                <X className="h-3.5 w-3.5 mr-1.5" /> Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
