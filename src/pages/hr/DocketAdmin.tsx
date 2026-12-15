import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { extractDriveId, driveThumbnailUrl } from "@/lib/driveUrl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { FileText, Film, Plus, Pencil, Trash2, ExternalLink, BookOpen, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

type DocketItem = {
  id: string;
  title: string;
  description: string | null;
  item_type: "doc" | "video";
  drive_url: string;
  category: string | null;
  thumbnail_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

type FormState = {
  id?: string;
  title: string;
  description: string;
  item_type: "doc" | "video";
  drive_url: string;
  category: string;
  thumbnail_url: string;
  sort_order: number;
};

const emptyForm: FormState = {
  title: "",
  description: "",
  item_type: "doc",
  drive_url: "",
  category: "",
  thumbnail_url: "",
  sort_order: 0,
};

export default function DocketAdmin() {
  const { user } = useAuth();
  const [items, setItems] = useState<DocketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await (supabase as any)
      .from("docket_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    setItems((data as DocketItem[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => { setForm({ ...emptyForm, sort_order: items.length }); setOpen(true); };
  const openEdit = (item: DocketItem) => {
    setForm({
      id: item.id,
      title: item.title,
      description: item.description || "",
      item_type: item.item_type,
      drive_url: item.drive_url,
      category: item.category || "",
      thumbnail_url: item.thumbnail_url || "",
      sort_order: item.sort_order,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim() || !form.drive_url.trim()) {
      toast({ title: "Missing info", description: "Title and Drive link are required.", variant: "destructive" });
      return;
    }
    if (!extractDriveId(form.drive_url)) {
      toast({ title: "Invalid Google Drive link", description: "Paste a valid docs.google.com or drive.google.com URL.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload: any = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      item_type: form.item_type,
      drive_url: form.drive_url.trim(),
      category: form.category.trim() || null,
      thumbnail_url: form.thumbnail_url.trim() || null,
      sort_order: form.sort_order || 0,
    };
    let error;
    if (form.id) {
      ({ error } = await (supabase as any).from("docket_items").update(payload).eq("id", form.id));
    } else {
      payload.created_by = user?.id;
      ({ error } = await (supabase as any).from("docket_items").insert(payload));
    }
    setSaving(false);
    if (error) {
      toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: form.id ? "Updated" : "Added", description: `"${payload.title}" is live in Docket.` });
    setOpen(false);
    load();
  };

  const remove = async (item: DocketItem) => {
    if (!confirm(`Remove "${item.title}" from Docket?`)) return;
    const { error } = await (supabase as any).from("docket_items").delete().eq("id", item.id);
    if (error) {
      toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  };

  const toggleActive = async (item: DocketItem, next: boolean) => {
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_active: next } : i)));
    const { error } = await (supabase as any)
      .from("docket_items")
      .update({ is_active: next })
      .eq("id", item.id);
    if (error) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, is_active: !next } : i)));
      toast({ title: "Couldn't update", description: error.message, variant: "destructive" });
    }
  };

  const persistOrder = async (list: DocketItem[]) => {
    const updates = list.map((item, idx) =>
      (supabase as any).from("docket_items").update({ sort_order: idx }).eq("id", item.id)
    );
    const results = await Promise.all(updates);
    const failed = results.find((r: any) => r.error);
    if (failed) {
      toast({ title: "Couldn't save order", description: (failed as any).error.message, variant: "destructive" });
      load();
    }
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) { setDragId(null); setOverId(null); return; }
    const fromIdx = items.findIndex((i) => i.id === dragId);
    const toIdx = items.findIndex((i) => i.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const withOrder = next.map((i, idx) => ({ ...i, sort_order: idx }));
    setItems(withOrder);
    setDragId(null);
    setOverId(null);
    persistOrder(withOrder);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Docket Manager</h1>
          <p className="text-muted-foreground mt-1">Curate the company knowledge library. Drag to reorder, toggle to show or hide.</p>
        </div>
        <Button onClick={openNew} className="gap-2">
          <Plus className="h-4 w-4" /> Add item
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <BookOpen className="h-10 w-10 text-muted-foreground/60 mx-auto mb-3" />
          <p className="text-muted-foreground mb-4">Nothing here yet.</p>
          <Button onClick={openNew} variant="outline">Add your first item</Button>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const thumb = item.thumbnail_url || driveThumbnailUrl(item.drive_url, 200);
            const isVideo = item.item_type === "video";
            const isDragging = dragId === item.id;
            const isOver = overId === item.id && dragId && dragId !== item.id;
            return (
              <Card
                key={item.id}
                draggable
                onDragStart={() => setDragId(item.id)}
                onDragOver={(e) => { e.preventDefault(); setOverId(item.id); }}
                onDragLeave={() => setOverId((cur) => (cur === item.id ? null : cur))}
                onDrop={(e) => { e.preventDefault(); handleDrop(item.id); }}
                onDragEnd={() => { setDragId(null); setOverId(null); }}
                className={cn(
                  "p-3 flex items-center gap-3 transition-all",
                  isDragging && "opacity-40",
                  isOver && "border-primary ring-2 ring-primary/30",
                  !item.is_active && "opacity-60"
                )}
              >
                <button
                  type="button"
                  aria-label="Drag to reorder"
                  className="cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground p-1 shrink-0"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <GripVertical className="h-5 w-5" />
                </button>
                <div className="h-16 w-24 rounded-lg overflow-hidden bg-muted flex items-center justify-center shrink-0">
                  {thumb ? (
                    <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                  ) : isVideo ? <Film className="h-6 w-6 text-muted-foreground/60" /> : <FileText className="h-6 w-6 text-muted-foreground/60" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider",
                      isVideo ? "bg-red-500/15 text-red-400" : "bg-blue-500/15 text-blue-400"
                    )}>
                      {isVideo ? <Film className="h-2.5 w-2.5" /> : <FileText className="h-2.5 w-2.5" />}
                      {isVideo ? "Video" : "Doc"}
                    </span>
                    {item.category && <span className="text-[11px] text-muted-foreground">{item.category}</span>}
                    {!item.is_active && (
                      <span className="text-[10px] uppercase tracking-wider rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Hidden</span>
                    )}
                  </div>
                  <h3 className="font-medium truncate mt-0.5">{item.title}</h3>
                  {item.description && <p className="text-xs text-muted-foreground truncate">{item.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-2 pr-1" title={item.is_active ? "Visible to team" : "Hidden from team"}>
                    <Switch checked={item.is_active} onCheckedChange={(v) => toggleActive(item, v)} />
                  </div>
                  <a href={item.drive_url} target="_blank" rel="noreferrer" className="h-9 w-9 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors" title="Open in Drive">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button onClick={() => openEdit(item)} className="h-9 w-9 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors" title="Edit">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(item)} className="h-9 w-9 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors" title="Delete">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit item" : "Add to Docket"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.item_type} onValueChange={(v: "doc" | "video") => setForm({ ...form, item_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="doc">Document</SelectItem>
                  <SelectItem value="video">Video</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Employee Handbook 2026" />
            </div>
            <div className="space-y-2">
              <Label>Google Drive link *</Label>
              <Input value={form.drive_url} onChange={(e) => setForm({ ...form, drive_url: e.target.value })} placeholder="https://drive.google.com/... or docs.google.com/..." />
              <p className="text-[11px] text-muted-foreground">Set the Drive item's sharing to "Anyone with the link" so the whole team can view it.</p>
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What's this about?" />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Policies" />
            </div>
            <div className="space-y-2">
              <Label>Custom thumbnail URL (optional)</Label>
              <Input value={form.thumbnail_url} onChange={(e) => setForm({ ...form, thumbnail_url: e.target.value })} placeholder="Leave blank to auto-use Drive thumbnail" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : form.id ? "Save changes" : "Add to Docket"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
