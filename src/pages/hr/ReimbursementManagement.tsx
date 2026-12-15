import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { IndianRupee, Paperclip, Plus, Check, X, ExternalLink, ChevronLeft, ChevronRight } from "lucide-react";

const sb: any = supabase;

type Reimb = {
  id: string;
  user_id: string;
  title: string;
  expense_date: string;
  amount: number;
  status: string;
  category_id: string | null;
  files: any[];
  notes: string | null;
  created_at: string;
};

const isImage = (f: any) =>
  (f?.type || "").startsWith("image/") || /\.(png|jpe?g|gif|webp|heic|avif|bmp)$/i.test(f?.name || "");

export default function ReimbursementManagement() {
  const { user } = useAuth();
  const [items, setItems] = useState<Reimb[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [advances, setAdvances] = useState<{ id: string; amount: number; note: string | null; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advAmount, setAdvAmount] = useState("");
  const [advNote, setAdvNote] = useState("");

  const [rejectFor, setRejectFor] = useState<Reimb | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  // signed url cache for previews: path -> url
  const [previews, setPreviews] = useState<Record<string, string>>({});
  // lightbox
  const [lightbox, setLightbox] = useState<{ files: any[]; index: number } | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: reimb }, { data: cats }, { data: advs }] = await Promise.all([
      sb.from("reimbursements").select("*").order("created_at", { ascending: false }),
      sb.from("reimbursement_categories").select("id,name"),
      sb.from("reimbursement_advances").select("*").order("created_at", { ascending: false }),
    ]);
    setItems(reimb || []);
    setCategories(Object.fromEntries((cats || []).map((c: any) => [c.id, c.name])));
    setAdvances(advs || []);
    const userIds = Array.from(new Set((reimb || []).map((r: any) => r.user_id)));
    if (userIds.length) {
      const { data: profs } = await sb.from("profiles").select("id,full_name").in("id", userIds);
      setProfiles(Object.fromEntries((profs || []).map((p: any) => [p.id, p.full_name])));
    }
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, []);

  // Batch-create signed URLs for all image attachments so they render inline (works inside PWA)
  useEffect(() => {
    const paths = items.flatMap((r) => (r.files || []).filter(isImage).map((f: any) => f.path)).filter(Boolean);
    const missing = paths.filter((p) => !previews[p]);
    if (missing.length === 0) return;
    (async () => {
      const { data } = await sb.storage.from("reimbursements").createSignedUrls(missing, 60 * 60);
      if (!data) return;
      const map: Record<string, string> = {};
      data.forEach((d: any) => { if (d?.signedUrl && d?.path) map[d.path] = d.signedUrl; });
      setPreviews((prev) => ({ ...prev, ...map }));
    })();
  }, [items]);

  const totalPending = items.filter(i => i.status === "pending").reduce((s, i) => s + Number(i.amount), 0);
  const totalApproved = items.filter(i => i.status === "approved").reduce((s, i) => s + Number(i.amount), 0);
  const totalAdvance = advances.reduce((s, a) => s + Number(a.amount), 0);
  const remainingAdvance = totalAdvance - totalApproved;

  const approve = async (r: Reimb) => {
    const { error } = await sb.from("reimbursements").update({
      status: "approved", reviewed_by: user?.id, reviewed_at: new Date().toISOString(),
    }).eq("id", r.id);
    if (error) return toast.error(error.message);
    // Delete attached files from storage to save space, then clear file refs
    const paths = (r.files || []).map((f: any) => f?.path).filter(Boolean);
    if (paths.length > 0) {
      await sb.storage.from("reimbursements").remove(paths);
      await sb.from("reimbursements").update({ files: [] }).eq("id", r.id);
    }
    toast.success("Approved");
    fetchAll();
  };

  const reject = async () => {
    if (!rejectFor) return;
    const { error } = await sb.from("reimbursements").update({
      status: "rejected", reviewed_by: user?.id, reviewed_at: new Date().toISOString(), notes: rejectNote,
    }).eq("id", rejectFor.id);
    if (error) return toast.error(error.message);
    toast.success("Rejected");
    setRejectFor(null); setRejectNote("");
    fetchAll();
  };

  const addAdvance = async () => {
    const amt = Number(advAmount);
    if (!amt || amt <= 0) return toast.error("Enter a valid amount");
    const { error } = await sb.from("reimbursement_advances").insert({
      amount: amt, note: advNote || null, added_by: user?.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Advance added");
    setAdvanceOpen(false); setAdvAmount(""); setAdvNote("");
    fetchAll();
  };

  const viewFile = async (path: string) => {
    const { data } = await sb.storage.from("reimbursements").createSignedUrl(path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const openLightbox = (files: any[], index: number) => setLightbox({ files, index });
  const step = (dir: number) => {
    if (!lightbox) return;
    const n = lightbox.files.length;
    setLightbox({ ...lightbox, index: (lightbox.index + dir + n) % n });
  };
  const current = lightbox?.files[lightbox.index];

  return (
    <div className="space-y-5 md:space-y-6 w-full min-w-0 overflow-x-hidden">
      <div>
        <h1 className="text-xl sm:text-2xl md:text-3xl font-display font-bold">Reimbursement Management</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">Review requests and manage company advances</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Pending</CardTitle></CardHeader>
          <CardContent className="text-lg sm:text-xl md:text-2xl font-bold flex items-center"><IndianRupee className="h-4 w-4" />{totalPending.toFixed(2)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Approved</CardTitle></CardHeader>
          <CardContent className="text-lg sm:text-xl md:text-2xl font-bold text-green-500 flex items-center"><IndianRupee className="h-4 w-4" />{totalApproved.toFixed(2)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Total Advance</CardTitle></CardHeader>
          <CardContent className="text-lg sm:text-xl md:text-2xl font-bold flex items-center"><IndianRupee className="h-4 w-4" />{totalAdvance.toFixed(2)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Advance Balance</CardTitle></CardHeader>
          <CardContent className={`text-lg sm:text-xl md:text-2xl font-bold flex items-center ${remainingAdvance < 0 ? "text-destructive" : "text-primary"}`}>
            <IndianRupee className="h-4 w-4" />{remainingAdvance.toFixed(2)}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 space-y-0">
          <CardTitle className="text-base sm:text-lg">Advance Funding</CardTitle>
          <Dialog open={advanceOpen} onOpenChange={setAdvanceOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="w-full sm:w-auto"><Plus className="h-4 w-4 mr-1" /> Add Advance</Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
              <DialogHeader><DialogTitle>Load Advance Amount</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Amount (₹)</Label>
                  <Input type="number" min="0" step="0.01" value={advAmount} onChange={(e) => setAdvAmount(e.target.value)} />
                </div>
                <div>
                  <Label>Note (optional)</Label>
                  <Input value={advNote} onChange={(e) => setAdvNote(e.target.value)} />
                </div>
                <Button onClick={addAdvance} className="w-full">Add Advance</Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="space-y-2">
          {advances.length === 0 ? (
            <p className="text-sm text-muted-foreground">No advances loaded yet. Approved reimbursements will be adjusted against advances when added.</p>
          ) : advances.map(a => (
            <div key={a.id} className="flex items-center justify-between gap-2 p-2 rounded border border-border text-xs sm:text-sm">
              <span className="min-w-0 truncate">{new Date(a.created_at).toLocaleDateString()} {a.note && `· ${a.note}`}</span>
              <span className="font-semibold shrink-0">₹{Number(a.amount).toFixed(2)}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base sm:text-lg">All Requests</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No requests.</p>
          ) : items.map((r) => {
            const imageFiles = (r.files || []).filter(isImage);
            const otherFiles = (r.files || []).filter((f: any) => !isImage(f));
            return (
              <div key={r.id} className="p-3 rounded-lg border border-border space-y-3">
                <div className="flex items-start justify-between gap-2 sm:gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium truncate max-w-full">{r.title}</p>
                      <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground break-words">
                      {profiles[r.user_id] || "Unknown"} · {categories[r.category_id || ""] || "—"} · {new Date(r.expense_date).toLocaleDateString()} · ₹{Number(r.amount).toFixed(2)}
                    </p>
                    {r.notes && <p className="text-xs italic mt-1 break-words">Note: {r.notes}</p>}
                  </div>
                  {r.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" onClick={() => approve(r)}><Check className="h-4 w-4" /></Button>
                      <Button size="sm" variant="destructive" onClick={() => setRejectFor(r)}><X className="h-4 w-4" /></Button>
                    </div>
                  )}
                </div>

                {imageFiles.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {imageFiles.map((f: any, i: number) => (
                      <button
                        key={i}
                        onClick={() => openLightbox(imageFiles, i)}
                        className="relative aspect-square rounded-md overflow-hidden border border-border bg-muted"
                        aria-label={`View receipt ${f.name}`}
                      >
                        {previews[f.path] ? (
                          <img src={previews[f.path]} alt={`Receipt ${f.name}`} loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-[10px] text-muted-foreground">Loading…</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {otherFiles.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {otherFiles.map((f: any, i: number) => (
                      <button key={i} onClick={() => viewFile(f.path)} className="text-xs text-primary hover:underline flex items-center gap-1 max-w-full">
                        <Paperclip className="h-3 w-3 shrink-0" /><span className="truncate">{f.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && setRejectFor(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader><DialogTitle>Reject Request</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Label>Reason (optional)</Label>
            <Textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
            <Button variant="destructive" onClick={reject} className="w-full">Reject</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Receipt lightbox — keeps images viewable inside the installed PWA */}
      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-3xl p-3 sm:p-5">
          <DialogHeader>
            <DialogTitle className="text-sm sm:text-base truncate pr-8">{current?.name || "Receipt"}</DialogTitle>
          </DialogHeader>
          <div className="relative flex items-center justify-center bg-muted/40 rounded-md overflow-hidden">
            {current && previews[current.path] && (
              <img
                src={previews[current.path]}
                alt={`Receipt ${current.name}`}
                className="max-h-[65vh] w-auto max-w-full object-contain"
              />
            )}
            {lightbox && lightbox.files.length > 1 && (
              <>
                <button onClick={() => step(-1)} aria-label="Previous receipt"
                  className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-2 border border-border">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button onClick={() => step(1)} aria-label="Next receipt"
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-2 border border-border">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {lightbox ? `${lightbox.index + 1} / ${lightbox.files.length}` : ""}
            </span>
            {current && (
              <Button size="sm" variant="outline" onClick={() => viewFile(current.path)}>
                <ExternalLink className="h-4 w-4 mr-1" /> Open full size
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
