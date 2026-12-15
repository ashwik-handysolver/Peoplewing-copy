import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Pencil, Trash2, TrendingUp, IndianRupee } from "lucide-react";
import { format } from "date-fns";

type IncType = "percent" | "amount";

interface Profile {
  id: string;
  full_name: string;
  email: string;
  designation?: string | null;
}

interface Appraisal {
  id: string;
  user_id: string;
  effective_date: string;
  previous_designation: string | null;
  new_designation: string | null;
  current_fixed: number;
  fixed_increment_type: IncType;
  fixed_increment_value: number;
  new_fixed: number;
  current_variable: number;
  variable_increment_type: IncType;
  variable_increment_value: number;
  new_variable: number;
  notes: string | null;
  created_at: string;
}

const emptyForm = {
  user_id: "",
  effective_date: format(new Date(), "yyyy-MM-dd"),
  previous_designation: "",
  new_designation: "",
  current_fixed: "0",
  fixed_increment_type: "percent" as IncType,
  fixed_increment_value: "0",
  current_variable: "0",
  variable_increment_type: "percent" as IncType,
  variable_increment_value: "0",
  notes: "",
};

const computeNew = (current: number, type: IncType, value: number) =>
  type === "percent" ? current + (current * value) / 100 : current + value;

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);

export default function Appraisals() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [appraisals, setAppraisals] = useState<Appraisal[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [filterUser, setFilterUser] = useState<string>("all");

  const profileMap = useMemo(() => {
    const m = new Map<string, Profile>();
    profiles.forEach((p) => m.set(p.id, p));
    return m;
  }, [profiles]);

  const load = async () => {
    setLoading(true);
    const [{ data: pData }, { data: aData }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, designation").order("full_name"),
      supabase.from("appraisals").select("*").order("effective_date", { ascending: false }),
    ]);
    setProfiles((pData as Profile[]) || []);
    setAppraisals((aData as Appraisal[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const newFixed = computeNew(
    Number(form.current_fixed) || 0,
    form.fixed_increment_type,
    Number(form.fixed_increment_value) || 0
  );
  const newVariable = computeNew(
    Number(form.current_variable) || 0,
    form.variable_increment_type,
    Number(form.variable_increment_value) || 0
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (a: Appraisal) => {
    setEditingId(a.id);
    setForm({
      user_id: a.user_id,
      effective_date: a.effective_date,
      previous_designation: a.previous_designation ?? "",
      new_designation: a.new_designation ?? "",
      current_fixed: String(a.current_fixed),
      fixed_increment_type: a.fixed_increment_type,
      fixed_increment_value: String(a.fixed_increment_value),
      current_variable: String(a.current_variable),
      variable_increment_type: a.variable_increment_type,
      variable_increment_value: String(a.variable_increment_value),
      notes: a.notes ?? "",
    });
    setOpen(true);
  };

  const onUserChange = (uid: string) => {
    const p = profileMap.get(uid);
    setForm((f) => ({
      ...f,
      user_id: uid,
      previous_designation: p?.designation || f.previous_designation,
    }));
  };

  const save = async () => {
    if (!form.user_id || !form.effective_date) {
      toast({ title: "Missing fields", description: "Employee and effective date are required.", variant: "destructive" });
      return;
    }
    const payload = {
      user_id: form.user_id,
      effective_date: form.effective_date,
      previous_designation: form.previous_designation || null,
      new_designation: form.new_designation || null,
      current_fixed: Number(form.current_fixed) || 0,
      fixed_increment_type: form.fixed_increment_type,
      fixed_increment_value: Number(form.fixed_increment_value) || 0,
      new_fixed: newFixed,
      current_variable: Number(form.current_variable) || 0,
      variable_increment_type: form.variable_increment_type,
      variable_increment_value: Number(form.variable_increment_value) || 0,
      new_variable: newVariable,
      notes: form.notes || null,
      created_by: user?.id ?? null,
    };

    const { error } = editingId
      ? await supabase.from("appraisals").update(payload).eq("id", editingId)
      : await supabase.from("appraisals").insert(payload);

    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: editingId ? "Appraisal updated" : "Appraisal created" });
    setOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this appraisal record?")) return;
    const { error } = await supabase.from("appraisals").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Deleted" });
    load();
  };

  const filtered = filterUser === "all" ? appraisals : appraisals.filter((a) => a.user_id === filterUser);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-primary" />
            Appraisals
          </h1>
          <p className="text-sm text-muted-foreground">
            Record salary revisions, increments, and designation changes per employee.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterUser} onValueChange={setFilterUser}>
            <SelectTrigger className="w-[220px]"><SelectValue placeholder="Filter by employee" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All employees</SelectItem>
              {profiles.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />New Appraisal</Button>
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Effective Date</TableHead>
              <TableHead>Designation</TableHead>
              <TableHead className="text-right">Fixed (Old → New)</TableHead>
              <TableHead className="text-right">Variable (Old → New)</TableHead>
              <TableHead className="text-right">Total (Old → New)</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No appraisals yet.</TableCell></TableRow>
            ) : filtered.map((a) => {
              const p = profileMap.get(a.user_id);
              const renderMoney = (
                oldVal: number,
                newVal: number,
                incLabel: string,
                tone: "fixed" | "variable" | "total" = "fixed",
                pctLabel?: string,
              ) => {
                const diff = newVal - oldVal;
                const up = diff > 0;
                const toneClass =
                  tone === "total" ? "text-primary" : up ? "text-emerald-500" : "text-muted-foreground";
                return (
                  <div className="flex flex-col items-end gap-1 tabular-nums">
                    <div className="flex items-baseline gap-2 leading-none">
                      <span className="text-xs text-muted-foreground line-through">₹{inr(oldVal)}</span>
                      <span className={`text-base font-semibold ${tone === "total" ? "text-primary" : "text-foreground"}`}>
                        ₹{inr(newVal)}
                      </span>
                    </div>
                    <div className={`text-[11px] font-medium ${toneClass}`}>
                      {up ? "▲" : diff < 0 ? "▼" : ""} {incLabel}
                      {pctLabel ? <span className="text-muted-foreground"> · {pctLabel}</span> : null}
                    </div>
                  </div>
                );
              };
              return (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="font-medium">{p?.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{p?.email}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{format(new Date(a.effective_date), "dd MMM yyyy")}</TableCell>
                  <TableCell>
                    {a.previous_designation || "—"}
                    {a.new_designation && a.new_designation !== a.previous_designation && (
                      <span className="text-primary"> → {a.new_designation}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {renderMoney(
                      Number(a.current_fixed),
                      Number(a.new_fixed),
                      a.fixed_increment_type === "percent"
                        ? `+${a.fixed_increment_value}%`
                        : `+₹${inr(a.fixed_increment_value)}`,
                      "fixed",
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {renderMoney(
                      Number(a.current_variable),
                      Number(a.new_variable),
                      a.variable_increment_type === "percent"
                        ? `+${a.variable_increment_value}%`
                        : `+₹${inr(a.variable_increment_value)}`,
                      "variable",
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {(() => {
                      const oldTotal = Number(a.current_fixed) + Number(a.current_variable);
                      const newTotal = Number(a.new_fixed) + Number(a.new_variable);
                      const diff = newTotal - oldTotal;
                      const pct = oldTotal > 0 ? (diff / oldTotal) * 100 : 0;
                      return renderMoney(
                        oldTotal,
                        newTotal,
                        `+₹${inr(diff)}`,
                        "total",
                        oldTotal > 0 ? `${pct.toFixed(1)}%` : undefined,
                      );
                    })()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(a)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(a.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Appraisal" : "New Appraisal"}</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Employee *</Label>
              <Select value={form.user_id} onValueChange={onUserChange}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Effective Date *</Label>
              <Input type="date" value={form.effective_date} onChange={(e) => setForm({ ...form, effective_date: e.target.value })} />
            </div>

            <div className="space-y-2">
              <Label>Previous Designation</Label>
              <Input value={form.previous_designation} onChange={(e) => setForm({ ...form, previous_designation: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>New Designation</Label>
              <Input value={form.new_designation} onChange={(e) => setForm({ ...form, new_designation: e.target.value })} />
            </div>

            <div className="md:col-span-2 mt-2">
              <h3 className="font-semibold text-sm uppercase text-muted-foreground tracking-wide">Fixed Pay</h3>
            </div>
            <div className="space-y-2">
              <Label>Current Fixed (₹)</Label>
              <Input type="number" value={form.current_fixed} onChange={(e) => setForm({ ...form, current_fixed: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>Increment Type</Label>
                <Select value={form.fixed_increment_type} onValueChange={(v: IncType) => setForm({ ...form, fixed_increment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percent (%)</SelectItem>
                    <SelectItem value="amount">Amount (₹)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Increment Value</Label>
                <Input type="number" value={form.fixed_increment_value} onChange={(e) => setForm({ ...form, fixed_increment_value: e.target.value })} />
              </div>
            </div>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              New Fixed: <span className="font-semibold text-foreground">₹ {inr(newFixed)}</span>
            </div>

            <div className="md:col-span-2 mt-2">
              <h3 className="font-semibold text-sm uppercase text-muted-foreground tracking-wide">Variable Pay</h3>
            </div>
            <div className="space-y-2">
              <Label>Current Variable (₹)</Label>
              <Input type="number" value={form.current_variable} onChange={(e) => setForm({ ...form, current_variable: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>Increment Type</Label>
                <Select value={form.variable_increment_type} onValueChange={(v: IncType) => setForm({ ...form, variable_increment_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">Percent (%)</SelectItem>
                    <SelectItem value="amount">Amount (₹)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Increment Value</Label>
                <Input type="number" value={form.variable_increment_value} onChange={(e) => setForm({ ...form, variable_increment_value: e.target.value })} />
              </div>
            </div>
            <div className="md:col-span-2 text-sm text-muted-foreground">
              New Variable: <span className="font-semibold text-foreground">₹ {inr(newVariable)}</span>
            </div>

            <div className="md:col-span-2 space-y-2">
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Cycle name, justification, etc." />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editingId ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
