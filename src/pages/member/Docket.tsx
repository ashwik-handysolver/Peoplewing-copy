import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { drivePreviewUrl, driveThumbnailUrl } from "@/lib/driveUrl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { FileText, PlayCircle, Search, Maximize2, BookOpen, Film, Library } from "lucide-react";
import { cn } from "@/lib/utils";

type DocketItem = {
  id: string;
  title: string;
  description: string | null;
  item_type: "doc" | "video";
  drive_url: string;
  category: string | null;
  thumbnail_url: string | null;
  created_at: string;
};

type Tab = "all" | "doc" | "video";

export default function Docket() {
  const [items, setItems] = useState<DocketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<DocketItem | null>(null);
  const [category, setCategory] = useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await (supabase as any)
        .from("docket_items")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (!cancelled) {
        setItems((data as DocketItem[]) || []);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => i.category && set.add(i.category));
    return Array.from(set).sort();
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (tab !== "all" && i.item_type !== tab) return false;
      if (category !== "all" && i.category !== category) return false;
      if (q) {
        const s = q.toLowerCase();
        if (!i.title.toLowerCase().includes(s) &&
            !(i.description || "").toLowerCase().includes(s) &&
            !(i.category || "").toLowerCase().includes(s)) return false;
      }
      return true;
    });
  }, [items, tab, q, category]);

  const stats = useMemo(() => ({
    total: items.length,
    docs: items.filter((i) => i.item_type === "doc").length,
    videos: items.filter((i) => i.item_type === "video").length,
  }), [items]);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-background to-background p-6 md:p-8">
        <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-accent/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/60 backdrop-blur px-3 py-1 text-xs text-muted-foreground mb-3">
              <Library className="h-3.5 w-3.5 text-primary" />
              Company knowledge hub
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">Docket</h1>
            <p className="text-muted-foreground mt-1.5 max-w-xl">
              Handbooks, playbooks, walkthroughs, and everything worth watching in one place.
            </p>
          </div>
          <div className="flex gap-3">
            <StatChip icon={BookOpen} label="Docs" value={stats.docs} />
            <StatChip icon={Film} label="Videos" value={stats.videos} />
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex rounded-full border border-border/60 bg-background/60 backdrop-blur p-1 self-start">
          {(["all", "doc", "video"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "px-4 py-1.5 text-sm rounded-full transition-all capitalize",
                tab === t
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t === "all" ? "All" : t === "doc" ? "Docs" : "Videos"}
            </button>
          ))}
        </div>

        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto flex-1 pb-1 [&::-webkit-scrollbar]:h-1">
            <CategoryChip active={category === "all"} onClick={() => setCategory("all")}>All</CategoryChip>
            {categories.map((c) => (
              <CategoryChip key={c} active={category === c} onClick={() => setCategory(c)}>{c}</CategoryChip>
            ))}
          </div>
        )}

        <div className="relative md:ml-auto md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Docket…"
            className="pl-9 rounded-full bg-background/60 backdrop-blur"
          />
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-64 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <BookOpen className="h-10 w-10 text-muted-foreground/60 mx-auto mb-3" />
          <p className="text-muted-foreground">No items yet. Check back soon!</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <DocketCard key={item.id} item={item} onOpen={() => setActive(item)} />
          ))}
        </div>
      )}

      {/* Viewer */}
      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-w-5xl w-[95vw] p-0 overflow-hidden">
          {active && (
            <>
              <DialogHeader className="p-5 pb-3 border-b border-border/60">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <DialogTitle className="text-xl font-display truncate">{active.title}</DialogTitle>
                    {active.description && (
                      <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{active.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      const el = document.getElementById(`docket-iframe-${active.id}`);
                      if (el?.requestFullscreen) el.requestFullscreen();
                    }}
                    className="shrink-0 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground border border-border/60 rounded-full px-3 py-1.5"
                  >
                    <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
                  </button>
                </div>
              </DialogHeader>
              <div className="bg-black">
                <iframe
                  id={`docket-iframe-${active.id}`}
                  key={active.id}
                  src={drivePreviewUrl(active.drive_url)}
                  className="w-full aspect-video"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatChip({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-border/60 bg-background/60 backdrop-blur px-4 py-2.5">
      <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <div className="text-lg font-semibold leading-none">{value}</div>
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function CategoryChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1.5 text-xs transition-all",
        active
          ? "border-primary/50 bg-primary/10 text-primary"
          : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
      )}
    >
      {children}
    </button>
  );
}

function DocketCard({ item, onOpen }: { item: DocketItem; onOpen: () => void }) {
  const isVideo = item.item_type === "video";
  const thumb = item.thumbnail_url || driveThumbnailUrl(item.drive_url, 640);
  return (
    <button
      onClick={onOpen}
      className="group text-left rounded-2xl overflow-hidden border border-border/60 bg-card hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-0.5 transition-all"
    >
      <div className="relative aspect-video bg-gradient-to-br from-muted to-muted/40 overflow-hidden">
        {thumb ? (
          <img
            src={thumb}
            alt=""
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center">
            {isVideo ? <Film className="h-10 w-10 text-muted-foreground/40" /> : <FileText className="h-10 w-10 text-muted-foreground/40" />}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        {isVideo && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-14 w-14 rounded-full bg-background/70 backdrop-blur-md flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
              <PlayCircle className="h-8 w-8 text-primary" />
            </div>
          </div>
        )}
        <div className="absolute top-3 left-3">
          <span className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider backdrop-blur",
            isVideo ? "bg-red-500/20 text-red-300 border border-red-500/30" : "bg-blue-500/20 text-blue-300 border border-blue-500/30"
          )}>
            {isVideo ? <Film className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
            {isVideo ? "Video" : "Doc"}
          </span>
        </div>
      </div>
      <div className="p-4">
        <h3 className="font-medium leading-snug line-clamp-2 group-hover:text-primary transition-colors">{item.title}</h3>
        {item.description && (
          <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{item.description}</p>
        )}
        {item.category && (
          <div className="mt-3">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground/80">{item.category}</span>
          </div>
        )}
      </div>
    </button>
  );
}
