import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardSectionState({ loading, error, onRetry }: {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  if (error) return (
    <div role="status" className="space-y-2 py-3">
      <p className="text-sm text-muted-foreground">This section is temporarily unavailable.</p>
      <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
    </div>
  );
  return loading ? <Skeleton className="h-20 w-full" aria-label="Loading section" /> : null;
}