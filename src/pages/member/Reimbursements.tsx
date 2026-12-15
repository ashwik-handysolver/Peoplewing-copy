import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Paperclip, IndianRupee, Trash2, X } from "lucide-react";


const sb: any = supabase;

type Reimb = {
  id: string;
  title: string;
  expense_date: string;
  amount: number;
  status: string;
  category_id: string | null;
  files: any[];
  notes: string | null;
  created_at: string;
};

export default function Reimbursements() {
  const { user } = useAuth();
  const [items, setItems] = useState<Reimb[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [expenseDate, setExpenseDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const fetchAll = async () => {
    if (!user) return;
    setLoading(true);
    const [{ data: reimb }, { data: cats }] = await Promise.all([
      sb.from("reimbursements").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("reimbursement_categories").select("id,name").eq("is_active", true).order("name"),
    ]);
    setItems(reimb || []);
    setCategories(cats || []);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [user]);

  const totalPending = items.filter(i => i.status === "pending").reduce((s, i) => s + Number(i.amount), 0);
  const totalApproved = items.filter(i => i.status === "approved").reduce((s, i) => s + Number(i.amount), 0);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    setFiles([...files, ...list]);
    e.target.value = "";
  };

  const removeFile = (idx: number) => setFiles(files.filter((_, i) => i !== idx));

  const resetForm = () => {
    setTitle(""); setExpenseDate(""); setCategoryId(""); setAmount(""); setFiles([]);
  };

  const submit = async () => {
    if (!user) return;
    if (!title || !expenseDate || !categoryId || !amount) {
      toast.error("Please fill all required fields");
      return;
    }
    if (files.length === 0) {
      toast.error("Please attach at least one receipt");
      return;
    }
    setSubmitting(true);
    try {
      const uploaded: any[] = [];
      for (const file of files) {
        const path = `${user.id}/${Date.now()}-${file.name}`;
        const { error } = await sb.storage.from("reimbursements").upload(path, file);
        if (error) throw error;
        uploaded.push({ path, name: file.name, size: file.size, type: file.type });
      }
      const { error: insErr } = await sb.from("reimbursements").insert({
        user_id: user.id,
        title,
        expense_date: expenseDate,
        category_id: categoryId,
        amount: Number(amount),
        files: uploaded,
      });
      if (insErr) throw insErr;
      toast.success("Reimbursement submitted");
      setOpen(false);
      resetForm();
      fetchAll();
    } catch (e: any) {
      toast.error(e.message || "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelRequest = async (r: Reimb) => {
    if (!confirm("Delete this pending request?")) return;
    await sb.from("reimbursements").delete().eq("id", r.id);
    fetchAll();
  };

  const viewFile = async (path: string) => {
    const { data } = await sb.storage.from("reimbursements").createSignedUrl(path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const catName = (id: string | null) => categories.find(c => c.id === id)?.name || "—";

  return (
    <div className="space-y-5 md:space-y-6 w-full min-w-0 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-display font-bold">Reimbursements</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">Raise and track your expense claims</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto"><Plus className="h-4 w-4 mr-1" /> New Request</Button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>New Reimbursement</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Name / Description</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Client lunch" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Date of expense</Label>
                  <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
                </div>
                <div>
                  <Label>Amount (₹)</Label>
                  <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Category</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Receipts</Label>
                <Input type="file" multiple onChange={onFileChange} className="text-xs sm:text-sm" />
                {files.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {files.map((f, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-xs bg-muted rounded px-2 py-1">
                        <span className="truncate min-w-0">{f.name} ({(f.size / 1024).toFixed(1)} KB)</span>
                        <button onClick={() => removeFile(i)} className="shrink-0"><X className="h-3 w-3" /></button>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Total: {(files.reduce((s, f) => s + f.size, 0) / 1024).toFixed(1)} KB / 2048 KB
                    </p>
                  </div>
                )}
              </div>
              <Button onClick={submit} disabled={submitting} className="w-full">
                {submitting ? "Submitting..." : "Submit Request"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs sm:text-sm text-muted-foreground">Total Pending</CardTitle></CardHeader>
          <CardContent className="text-lg sm:text-2xl font-bold flex items-center"><IndianRupee className="h-4 w-4 sm:h-5 sm:w-5" />{totalPending.toFixed(2)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs sm:text-sm text-muted-foreground">Total Approved</CardTitle></CardHeader>
          <CardContent className="text-lg sm:text-2xl font-bold flex items-center text-green-500"><IndianRupee className="h-4 w-4 sm:h-5 sm:w-5" />{totalApproved.toFixed(2)}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base sm:text-lg">My Requests</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No requests yet.</p>
          ) : items.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-2 sm:gap-3 p-3 rounded-lg border border-border">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium truncate max-w-full">{r.title}</p>
                  <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                    {r.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground break-words">
                  {catName(r.category_id)} · {new Date(r.expense_date).toLocaleDateString()} · ₹{Number(r.amount).toFixed(2)}
                </p>
                {r.notes && <p className="text-xs italic mt-1 break-words">Admin note: {r.notes}</p>}
                <div className="flex gap-2 mt-1 flex-wrap">
                  {r.files?.map((f: any, i: number) => (
                    <button key={i} onClick={() => viewFile(f.path)} className="text-xs text-primary hover:underline flex items-center gap-1 max-w-full">
                      <Paperclip className="h-3 w-3 shrink-0" /><span className="truncate">{f.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              {r.status === "pending" && (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => cancelRequest(r)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
