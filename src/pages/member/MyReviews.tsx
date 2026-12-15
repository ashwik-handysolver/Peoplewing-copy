import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, differenceInDays, isPast } from "date-fns";
import { ClipboardList, ExternalLink, CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Row {
  id: string;
  is_completed: boolean;
  completed_at: string | null;
  subject_id: string | null;
  review: { id: string; title: string; description: string | null; form_url: string; start_date: string; end_date: string; frequency: string; review_type: string } | null;
  subject_name?: string;
}

const freqLabel: Record<string, string> = {
  monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-Yearly", yearly: "Yearly",
};

export default function MyReviews() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"pending" | "all">("pending");

  const load = async () => {
    if (!user) return;
    const { data: assigns } = await supabase
      .from("feedback_assignments")
      .select("id, is_completed, completed_at, subject_id, review_id")
      .eq("assignee_id", user.id);

    const reviewIds = Array.from(new Set((assigns || []).map((a: any) => a.review_id)));
    let reviewsMap: Record<string, any> = {};
    if (reviewIds.length) {
      const { data: reviews } = await supabase
        .from("feedback_reviews")
        .select("*")
        .in("id", reviewIds);
      (reviews || []).forEach((r: any) => { reviewsMap[r.id] = r; });
    }

    const subjectIds = Array.from(new Set((assigns || []).map((a: any) => a.subject_id).filter(Boolean)));
    let subjectMap: Record<string, string> = {};
    if (subjectIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", subjectIds);
      (profs || []).forEach((p: any) => { subjectMap[p.id] = p.full_name; });
    }

    const list: Row[] = (assigns || []).map((a: any) => ({
      id: a.id,
      is_completed: a.is_completed,
      completed_at: a.completed_at,
      subject_id: a.subject_id,
      review: reviewsMap[a.review_id] || null,
      subject_name: a.subject_id ? subjectMap[a.subject_id] : undefined,
    })).filter((r) => r.review);

    list.sort((a, b) => {
      if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1;
      return (a.review!.end_date || "").localeCompare(b.review!.end_date || "");
    });
    setRows(list);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const markDone = async (id: string) => {
    await supabase.from("feedback_assignments")
      .update({ is_completed: true, completed_at: new Date().toISOString() })
      .eq("id", id);
    load();
  };

  const reopen = async (id: string) => {
    await supabase.from("feedback_assignments")
      .update({ is_completed: false, completed_at: null })
      .eq("id", id);
    load();
  };

  const today = new Date().toISOString().slice(0, 10);
  const visible = rows.filter((r) => {
    if (filter === "pending") return !r.is_completed && r.review!.start_date <= today;
    return true;
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center">
            <ClipboardList className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">My Reviews</h1>
            <p className="text-sm text-muted-foreground">Feedback forms assigned to you</p>
          </div>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-muted">
          {(["pending", "all"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                filter === f ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {f === "pending" ? "Active" : "All"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-success mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground">No reviews to fill right now</p>
          <p className="text-xs text-muted-foreground mt-1">You're all caught up.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => {
            const due = new Date(r.review!.end_date);
            const daysLeft = differenceInDays(due, new Date());
            const overdue = !r.is_completed && isPast(due) && daysLeft < 0;
            const notStarted = r.review!.start_date > today;
            return (
              <div key={r.id} className="rounded-2xl border border-border bg-card p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {r.is_completed
                      ? <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                      : <Circle className="h-5 w-5 text-muted-foreground shrink-0" />}
                    <p className="text-sm md:text-base font-semibold text-foreground">{r.review!.title}</p>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
                      {freqLabel[r.review!.frequency]}
                    </span>
                    {r.review!.review_type === "peer" && r.subject_name && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border bg-background/60 text-muted-foreground">
                        Peer: {r.subject_name}
                      </span>
                    )}
                  </div>
                  {r.review!.description && (
                    <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{r.review!.description}</p>
                  )}
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                    <span>Window: {format(new Date(r.review!.start_date), "MMM dd")} – {format(due, "MMM dd, yyyy")}</span>
                    {r.is_completed ? (
                      <span className="text-success font-medium">Submitted{r.completed_at ? ` · ${format(new Date(r.completed_at), "MMM dd")}` : ""}</span>
                    ) : notStarted ? (
                      <span className="text-muted-foreground">Opens {format(new Date(r.review!.start_date), "MMM dd")}</span>
                    ) : overdue ? (
                      <span className="text-destructive font-semibold">Overdue</span>
                    ) : (
                      <span className={cn(daysLeft <= 2 ? "text-warning font-semibold" : "")}>{daysLeft === 0 ? "Due today" : `${daysLeft} days left`}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={r.review!.form_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors",
                      notStarted ? "bg-muted text-muted-foreground pointer-events-none" : "bg-primary text-primary-foreground hover:bg-primary/90"
                    )}
                  >
                    Open form <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {r.is_completed ? (
                    <button onClick={() => reopen(r.id)}
                      className="text-xs font-medium px-2.5 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground">
                      Reopen
                    </button>
                  ) : (
                    <button onClick={() => markDone(r.id)} disabled={notStarted}
                      className="text-xs font-medium px-2.5 py-2 rounded-lg border border-border text-muted-foreground hover:text-success hover:border-success/40 disabled:opacity-40">
                      Mark done
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
