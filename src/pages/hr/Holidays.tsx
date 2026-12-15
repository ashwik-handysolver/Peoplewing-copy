import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { CalendarDays, Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { getHolidaysAll, invalidateOrgCache } from "@/lib/orgDataCache";

interface Holiday {
  id: string;
  name: string;
  date: string;
  type: string;
  created_at: string;
}

const HOLIDAY_TYPES = ["Festival", "National", "Regional", "Company", "Other"];

export default function Holidays() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", date: "", type: "Festival" });

  useEffect(() => {
    fetchHolidays();
  }, []);

  const fetchHolidays = async () => {
    const data = await getHolidaysAll();
    setHolidays((data as Holiday[]) || []);
  };

  const openAdd = () => {
    setEditId(null);
    setForm({ name: "", date: "", type: "Festival" });
    setDialogOpen(true);
  };

  const openEdit = (h: Holiday) => {
    setEditId(h.id);
    setForm({ name: h.name, date: h.date, type: h.type });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.date) {
      toast({ title: "Please fill all fields", variant: "destructive" });
      return;
    }
    if (editId) {
      const { error } = await supabase.from("holidays").update({ name: form.name, date: form.date, type: form.type }).eq("id", editId);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      invalidateOrgCache("holidays");
      toast({ title: "Holiday updated" });
    } else {
      const { error } = await supabase.from("holidays").insert({ name: form.name, date: form.date, type: form.type, created_by: user!.id });
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
      invalidateOrgCache("holidays");
      toast({ title: "Holiday added" });
    }
    setDialogOpen(false);
    fetchHolidays();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("holidays").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    invalidateOrgCache("holidays");
    toast({ title: "Holiday deleted" });
    fetchHolidays();
  };

  // Group holidays by month-year
  const grouped: Record<string, Holiday[]> = {};
  holidays.forEach((h) => {
    const key = format(parseISO(h.date), "MMMM yyyy").toUpperCase();
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(h);
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CalendarDays className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-display font-bold text-foreground">Holidays</h1>
        </div>
        <Button onClick={openAdd} className="gradient-primary text-primary-foreground gap-2">
          <Plus className="h-4 w-4" /> Add Holiday
        </Button>
      </div>

      {Object.keys(grouped).length === 0 && (
        <p className="text-sm text-muted-foreground">No holidays added yet.</p>
      )}

      {Object.entries(grouped).map(([month, items]) => (
        <div key={month} className="space-y-3">
          <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">{month}</p>
          <div className="space-y-2">
            {items.map((h) => {
              const d = parseISO(h.date);
              return (
                <div key={h.id} className="liquid-glass rounded-xl px-5 py-4 flex items-center gap-5">
                  <div className="flex flex-col items-center min-w-[48px]">
                    <span className="text-2xl font-bold font-display text-foreground">{format(d, "dd")}</span>
                    <span className="text-xs text-muted-foreground">{format(d, "EEE")}</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground">{h.name}</p>
                    <span className="inline-block mt-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                      {h.type}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEdit(h)} className="text-muted-foreground hover:text-foreground transition-colors p-1.5">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDelete(h.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? "Edit Holiday" : "Add Holiday"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Name</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Good Friday" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Date</label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Type</label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {HOLIDAY_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} className="gradient-primary text-primary-foreground">
              {editId ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
