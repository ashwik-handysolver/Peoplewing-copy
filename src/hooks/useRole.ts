import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { cached, withTimeout } from "@/lib/sessionCache";
import { getAppContext } from "@/lib/dashboardData";

export type AppRole = "admin" | "manager" | "employee" | "hr";

export const useRole = () => {
  const { user } = useAuth();
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setRoles([]);
      setLoading(false);
      return;
    }
    setLoading(true);

    cached(
      `roles:${user.id}`,
      async () => {
        // Usually arrives with the app-context read the shell already makes.
        const ctx = await getAppContext(user.id);
        if (ctx) return ctx.roles as AppRole[];
        const { data, error } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);
        // Never cache a failed read as "no roles" for the next 10 minutes.
        if (error) throw error;
        return (data || []).map((r) => r.role as AppRole);
      },
      10 * 60 * 1000,
    ).then((r) => {
      if (cancelled) return;
      setRoles(r);
      setLoading(false);
    }).catch(() => {
      if (cancelled) return;
      setRoles([]);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const isHR = roles.includes("admin") || roles.includes("manager");
  const isAdmin = roles.includes("admin");
  // Limited HR role: HR Dashboard + Leave Requests only
  const isHRLimited = roles.includes("hr") && !isHR;

  return { roles, isHR, isAdmin, isHRLimited, loading };
};
