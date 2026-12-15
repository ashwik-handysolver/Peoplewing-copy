import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { getMyProfileBits } from "@/lib/myProfileBits";
import { supabase } from "@/integrations/supabase/client";
import {
  backoffDelay,
  isRefreshConflict,
  isTransientAuthError,
  logAuthDiagnostic,
  readCachedSession,
  recoverSessionOnce,
} from "@/lib/authRecovery";

interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  sessionExpired: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
  sessionExpired: false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const manualSignOutRef = useRef(false);
  const initializingRef = useRef(true);
  const recoveryAttemptedRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    const applySession = (nextSession: Session | null) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession) setSessionExpired(false);
      setLoading(false);
    };

    const recoverWithoutRefresh = async (reason: string, error?: unknown) => {
      if (recoveryAttemptedRef.current) {
        if (mounted) {
          setSessionExpired(true);
          setLoading(false);
        }
        return;
      }
      recoveryAttemptedRef.current = true;
      logAuthDiagnostic(reason, error);
      const recovered = await recoverSessionOnce(() => supabase.auth.getSession());
      if (!mounted) return;
      if (recovered) applySession(recovered);
      else {
        setSessionExpired(true);
        setLoading(false);
      }
    };

    // Circuit breaker: on temporary 5xx/timeout/offline errors keep the cached
    // session and retry getSession() with capped backoff instead of signing out.
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryAttempt = 0;
    const MAX_RETRIES = 6;

    const scheduleRetry = () => {
      if (!mounted || retryTimer || retryAttempt >= MAX_RETRIES) return;
      const delay = backoffDelay(retryAttempt++);
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void loadSession();
      }, delay);
    };

    const rideOutTransient = (error: unknown) => {
      logAuthDiagnostic("transient-auth-error", error);
      const cached = readCachedSession();
      if (cached) applySession(cached);
      else if (mounted) setLoading(false);
      scheduleRetry();
    };

    const handleError = (error: unknown) => {
      if (isRefreshConflict(error)) return recoverWithoutRefresh("startup-refresh-conflict", error);
      if (isTransientAuthError(error)) return rideOutTransient(error);
      logAuthDiagnostic("startup-session-error", error);
      if (mounted) {
        setSessionExpired(true);
        setLoading(false);
      }
    };

    const loadSession = () =>
      supabase.auth.getSession()
        .then(({ data: { session }, error }) => {
          if (error) return handleError(error);
          // Supabase keeps the stored session on retryable refresh failures
          // but reports none; treat that as a transient outage.
          if (!session && readCachedSession()) return rideOutTransient({ status: 0, message: "refresh pending" });
          retryAttempt = 0;
          applySession(session);
        })
        .catch(handleError);

    const onWake = () => {
      if (document.visibilityState !== "visible" || !retryTimer) return;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      void loadSession();
    };
    window.addEventListener("online", onWake);
    document.addEventListener("visibilitychange", onWake);

    const safetyTimer = setTimeout(() => {
      if (!mounted) return;
      // Auth server still slow: keep the saved login rather than redirecting.
      const cached = readCachedSession();
      if (cached) rideOutTransient({ status: 0, message: "auth slow" });
      else setLoading(false);
    }, 6000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        logAuthDiagnostic(`state-${event.toLowerCase()}`);
        if (event === "SIGNED_OUT" && !manualSignOutRef.current) {
          if (!initializingRef.current) void recoverWithoutRefresh("unexpected-sign-out");
          return;
        }
        if (!session && event !== "SIGNED_OUT" && readCachedSession()) {
          clearTimeout(safetyTimer);
          return rideOutTransient({ status: 0, message: "refresh pending" });
        }
        applySession(session);
        clearTimeout(safetyTimer);
      }
    );

    loadSession().finally(() => {
      initializingRef.current = false;
      clearTimeout(safetyTimer);
    });

    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("online", onWake);
      document.removeEventListener("visibilitychange", onWake);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    manualSignOutRef.current = true;
    try {
      await supabase.auth.signOut({ scope: "local" });
      setSessionExpired(false);
    } finally {
      manualSignOutRef.current = false;
    }
  };

  // One lightweight status read per signed-in user per app load: deactivated
  // members are signed out on this device (the server already bans them).
  const checkedUserRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = user?.id;
    if (!uid || checkedUserRef.current === uid) return;
    checkedUserRef.current = uid;
    getMyProfileBits(uid)
      .then((data) => {
        if (data && data.is_active === false) {
          sessionStorage.setItem("peoplewing-deactivated", "1");
          void signOut();
        }
      }, () => { /* status re-checked on next load */ });
  }, [user?.id]);

  return (
    <AuthContext.Provider value={{ session, user, loading, sessionExpired, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
