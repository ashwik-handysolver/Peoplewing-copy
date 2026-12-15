import { Navigate } from "react-router-dom";
import { useRole } from "@/hooks/useRole";

export default function HRRoute({
  children,
  allowHRRole = false,
}: {
  children: React.ReactNode;
  /** Also allow the limited "HR" role (HR Dashboard + Leave Requests). */
  allowHRRole?: boolean;
}) {
  const { isHR, isHRLimited, loading } = useRole();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!isHR && !(allowHRRole && isHRLimited)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
