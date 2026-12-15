import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useRole } from "@/hooks/useRole";
import { getMyProfileBits } from "@/lib/myProfileBits";

export const useGoalPermission = () => {
  const { user } = useAuth();
  const { isAdmin, loading: roleLoading } = useRole();
  const [canCreate, setCanCreate] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setCanCreate(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    getMyProfileBits(user.id).then((p) => !!p?.can_create_goals).then((v) => {
      if (cancelled) return;
      setCanCreate(v || isAdmin);
      setLoading(false);
    }).catch(() => {
      if (cancelled) return;
      setCanCreate(isAdmin);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin]);

  return { canCreateGoals: canCreate || isAdmin, loading: loading || roleLoading };
};
