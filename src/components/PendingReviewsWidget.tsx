import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, differenceInDays, isPast } from "date-fns";
import { ClipboardList, ArrowRight, ExternalLink, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { cached, invalidate } from "@/lib/sessionCache";
import { getMyDashboardWidgets, invalidateDashboardWidgets } from "@/lib/dashboardData";

interface Row {
  id: string;
  is_completed: boolean;
  subject_id: string | null;
  review: { id: string; title: string; form_url: string; end_date: string; frequency: string; review_type: string } | null;
  subject_name?: string;
}

const freqLabel: Record<string, string> = {
  monthly: "Monthly", quarterly: "Quarterly", half_yearly: "Half-Yearly", yearly: "Yearly",
};

export default function PendingReviewsWidget() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    const today = new Date().toISOString().slice(0, 10);
    const assigns = await cached(
      `dashboard-pending-reviews:${user.id}`,
      async () => {
        const { data } = await supabase
          .from("feedback_assignments")
          .select("id, is_completed, subject_id, review_id")
          .eq("assignee_id", user.id)
          .eq("is_completed", false);
        return data || [];
      },
      2 * 60 * 1000,
    );

    const reviewIds = Array.from(new Set((assigns || []).map((a: any) => a.review_id)));
    let reviewsMap: Record<string, any> = {};
    if (reviewIds.length) {
      const reviews = await cached(
        `dashboard-pending-review-details:${reviewIds.sort().join(",")}`,
        async () => {
          const { data } = await supabase
            .from("feedback_reviews")
            .select("id, title, form_url, end_date, start_date, frequency, review_type")
            .in("id", reviewIds);
          return data || [];
        },
        2 * 60 * 1000,
      );
      (reviews || []).forEach((r: any) => { reviewsMap[r.id] = r; });
    }

    const subjectIds = Array.from(new Set((assigns || []).map((a: any) => a.subject_id).filter(Boolean)));
    let subjectMap: Record<string, string> = {};
    if (subjectIds.length) {
      const profs = await cached(
        `dashboard-pending-review-subjects:${subjectIds.sort().join(",")}`,
        async () => {
          const { data } = await supabase.from("profiles").select("id, full_name").in("id", subjectIds);
          return data || [];
        },
        5 * 60 * 1000,
      );
      (profs || []).forEach((p: any) => { subjectMap[p.id] = p.full_name; });
    }

    const list: Row[] = (assigns || [])
      .map((a: any) => ({
        id: a.id,
        is_completed: a.is_completed,
        subject_id: a.subject_id,
        review: reviewsMap[a.review_id] || null,
        subject_name: a.subject_id ? subjectMap[a.subject_id] : undefined,
      }))
      .filter((r) => r.review && r.review.start_date <= today);

    setRows(list);
    setLoading(false);
  };

  // First load comes from the dashboard's combined widgets read (assignments,
  // review details and subject names in one request). After marking one done
  // the widget re-reads with `load` above.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMyDashboardWidgets(user.id).then((widgets) => {
      if (cancelled) return;
      if (!widgets) { void load(); return; }
      const today = new Date().toISOString().slice(0, 10);
      setRows(widgets.reviews
        .map((r) => ({
          id: r.id,
          is_completed: r.is_completed,
          subject_id: r.subject_id,
          review: r.review,
          subject_name: r.subject_id ? r.subject_name ?? undefined : undefined,
        }))
        .filter((r) => r.review && r.review.start_date <= today));
      setLoading(false);
    }, () => { /* failed: stays hidden, as when its reads failed before */ });
    return () => { cancelled = true; };
  }, [user]);

  const markDone = async (id: string) => {
    await supabase.from("feedback_assignments")
      .update({ is_completed: true, completed_at: new Date().toISOString() })
      .eq("id", id);
    if (user) {
      invalidate(`dashboard-pending-reviews:${user.id}`);
      invalidateDashboardWidgets(user.id);
    }
    load();
  };

  if (loading || rows.length === 0) return null;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-border bg-card shadow-xl">
      <div className="absolute inset-0 opacity-25 pointer-events-none"
        style={{ background: "radial-gradient(circle at top left, hsl(260 80% 65% / 0.35), transparent 60%)" }}
      />
      <div className="relative p-5 md:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center">
              <ClipboardList className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="font-display font-bold text-foreground">Pending Reviews</h2>
              <p className="text-xs text-muted-foreground">{rows.length} feedback {rows.length === 1 ? "form" : "forms"} to fill</p>
            </div>
          </div>
          <button
            onClick={() => navigate("/my-reviews")}
            className="text-xs font-medium text-primary hover:text-primary/80 flex items-center gap-1"
          >
            View all <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="space-y-2">
          {rows.slice(0, 4).map((r) => {
            const due = new Date(r.review!.end_date);
            const daysLeft = differenceInDays(due, new Date());
            const overdue = isPast(due) && daysLeft < 0;
            return (
              <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/40 hover:bg-muted/70 transition-all">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{r.review!.title}</p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
                      {freqLabel[r.review!.frequency]}
                    </span>
                    {r.review!.review_type === "peer" && r.subject_name && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border bg-background/60 text-muted-foreground">
                        for {r.subject_name}
                      </span>
                    )}
                    <span className={cn(
                      "text-[10px]",
                      overdue ? "text-destructive font-semibold" :
                      daysLeft <= 2 ? "text-warning font-semibold" :
                      "text-muted-foreground"
                    )}>
                      {overdue ? `Overdue · ${format(due, "MMM dd")}` :
                        daysLeft === 0 ? "Due today" :
                        daysLeft === 1 ? "Due tomorrow" :
                        `${daysLeft} days left`}
                    </span>
                  </div>
                </div>
                <a
                  href={r.review!.form_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  onClick={() => markDone(r.id)}
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-success hover:border-success/40 transition-colors"
                  title="Mark as completed"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
