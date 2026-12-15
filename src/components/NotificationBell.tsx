import { useState, useEffect, useRef, useCallback } from "react";
import { Bell, Check, CheckCheck, Trash2, ExternalLink, BellRing, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { cached, invalidate, withTimeout } from "@/lib/sessionCache";
import { getAppContext } from "@/lib/dashboardData";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  link: string | null;
  created_at: string;
}

// Generate a short notification chime using Web Audio API
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;

    // Two-tone chime
    const frequencies = [830, 1050];
    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0, now + i * 0.12);
      gain.gain.linearRampToValueAtTime(0.15, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.35);
    });

    // Auto-close context after sound finishes
    setTimeout(() => ctx.close(), 600);
  } catch {
    // Audio not supported — silent fail
  }
}

// Request browser notification permission
async function requestPermission(): Promise<boolean> {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  const result = await Notification.requestPermission();
  return result === "granted";
}

function showBrowserNotification(title: string, body: string, link?: string | null) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  // Don't show if the tab is focused
  if (document.hasFocus()) return;

  const n = new window.Notification(title, {
    body,
    icon: "/pwa-icon-192.png",
    badge: "/pwa-icon-192.png",
    tag: "peoplewing-notification",
  } as NotificationOptions);

  if (link) {
    n.onclick = () => {
      window.focus();
      window.location.href = link;
      n.close();
    };
  }
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { isSupported: pushSupported, isSubscribed: pushSubscribed, subscribe: subscribePush } = usePushNotifications(open);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(
    typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted"
  );
  const [animateBell, setAnimateBell] = useState(false);
  const [pushBannerDismissed, setPushBannerDismissed] = useState(
    typeof window !== "undefined" && localStorage.getItem("pw_push_banner_dismissed") === "1"
  );
  const ref = useRef<HTMLDivElement>(null);
  const prevIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDone = useRef(false);
  // The 50-row list loads when the bell is first opened. Until then the badge
  // shows the unread count that arrives with the shared app-context read.
  const [listLoaded, setListLoaded] = useState(false);
  const listLoadedRef = useRef(false);
  const [unreadTotal, setUnreadTotal] = useState(0);

  const unreadCount = listLoaded ? notifications.filter((n) => !n.is_read).length : unreadTotal;

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await withTimeout<Notification[] | null>(
      cached(
        `notifications:${user.id}`,
        async () => {
          const { data } = await supabase
            .from("notifications")
            .select("id,title,message,type,is_read,link,created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(50);
          return (data || []) as Notification[];
        },
        30 * 1000,
      ),
      8000,
      null,
    );
    // Timed out: leave the list unloaded so the next open tries again.
    if (data) {
      const newIds = new Set(data.map((n) => n.id));

      // Detect newly arrived notifications (not on the first list load)
      if (listLoadedRef.current) {
        const brandNew = data.filter(
          (n) => !prevIdsRef.current.has(n.id) && !n.is_read
        );
        if (brandNew.length > 0) {
          playNotificationSound();
          setAnimateBell(true);
          setTimeout(() => setAnimateBell(false), 1000);

          // Show browser notification for the newest one
          const latest = brandNew[0];
          showBrowserNotification(latest.title, latest.message, latest.link);
        }
      }

      prevIdsRef.current = newIds;
      initialLoadDone.current = true;
      listLoadedRef.current = true;
      setListLoaded(true);
      setNotifications(data);
    }
    setLoading(false);
  }, [user]);

  const handleIncomingNotification = useCallback((payload: any) => {
    const row = payload.new as Notification | undefined;
    const oldRow = payload.old as Partial<Notification> | undefined;

    // Before the list is loaded the badge runs on the server's unread count,
    // so keep that count in step with live changes.
    if (!listLoadedRef.current) {
      const wasUnread = oldRow ? oldRow.is_read === false : false;
      const isUnread = row ? row.is_read === false : false;
      if (payload.eventType === "INSERT" && isUnread) setUnreadTotal((c) => c + 1);
      if (payload.eventType === "UPDATE" && wasUnread !== isUnread) setUnreadTotal((c) => Math.max(0, c + (isUnread ? 1 : -1)));
      if (payload.eventType === "DELETE" && wasUnread) setUnreadTotal((c) => Math.max(0, c - 1));
    }

    if (payload.eventType === "INSERT" && row) {
      invalidate(`notifications:${user?.id || ""}`);
      setNotifications((prev) => {
        if (prev.some((n) => n.id === row.id)) return prev;
        return [row, ...prev].slice(0, 50);
      });

      if (initialLoadDone.current && !row.is_read) {
        playNotificationSound();
        setAnimateBell(true);
        setTimeout(() => setAnimateBell(false), 1000);
        showBrowserNotification(row.title, row.message, row.link);
      }
      prevIdsRef.current.add(row.id);
      return;
    }

    if (payload.eventType === "UPDATE" && row) {
      invalidate(`notifications:${user?.id || ""}`);
      setNotifications((prev) => prev.map((n) => (n.id === row.id ? row : n)));
      return;
    }

    if (payload.eventType === "DELETE" && oldRow?.id) {
      invalidate(`notifications:${user?.id || ""}`);
      setNotifications((prev) => prev.filter((n) => n.id !== oldRow.id));
      prevIdsRef.current.delete(oldRow.id);
    }
  }, [user?.id]);

  // Keep latest handlers in refs so the realtime channel is created ONCE per
  // user and never torn down/re-subscribed on every render (channel churn was
  // hammering Supabase realtime and degrading the project).
  const fetchRef = useRef(fetchNotifications);
  fetchRef.current = fetchNotifications;
  const incomingRef = useRef(handleIncomingNotification);
  incomingRef.current = handleIncomingNotification;

  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;

    // Anything arriving over the live channel from now on is genuinely new.
    initialLoadDone.current = true;
    // Badge only: the unread count comes with the shared app-context read.
    // Before that database function exists, load the list as before.
    let cancelled = false;
    getAppContext(userId).then((ctx) => {
      if (cancelled) return;
      if (ctx) setUnreadTotal(Number(ctx.unread_notifications) || 0);
      else fetchRef.current();
    }, () => { /* badge stays empty; the list still loads when opened */ });

    if ("Notification" in window) {
      setPermissionGranted(Notification.permission === "granted");
    }

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => incomingRef.current(payload)
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // The list itself loads the first time the bell is opened.
  useEffect(() => {
    if (open && !listLoadedRef.current) void fetchRef.current();
  }, [open]);



  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const enableNotifications = async () => {
    // Try push subscription first (works when app is closed)
    if (pushSupported && !pushSubscribed) {
      const success = await subscribePush();
      if (success) {
        setPermissionGranted(true);
        toast.success("Push notifications enabled! You'll get alerts even when the app is closed.");
        return;
      }
    }
    // Fallback to browser notifications
    const granted = await requestPermission();
    setPermissionGranted(granted);
    if (granted) {
      toast.success("Browser notifications enabled!");
    } else {
      toast.error("Notification permission denied. You can enable it in your browser settings.");
    }
  };

  const markAsRead = async (id: string) => {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    if (user) invalidate(`notifications:${user.id}`);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  };

  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);
    if (user) invalidate(`notifications:${user.id}`);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const clearAll = async () => {
    const ids = notifications.map((n) => n.id);
    if (ids.length === 0) return;
    await supabase.from("notifications").delete().in("id", ids);
    if (user) invalidate(`notifications:${user.id}`);
    setNotifications([]);
  };

  const handleClick = (n: Notification) => {
    if (!n.is_read) markAsRead(n.id);
    if (n.link) {
      navigate(n.link);
      setOpen(false);
    }
  };

  const typeDot: Record<string, string> = {
    success: "bg-green-400",
    error: "bg-red-400",
    warning: "bg-yellow-400",
    info: "bg-primary",
  };

  return (
    <div className="relative" ref={ref}>
      {/* Bell button */}
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-full transition-all hover:bg-muted active:scale-95",
          animateBell && "animate-wiggle"
        )}
      >
        {animateBell ? (
          <BellRing className="h-5 w-5 text-primary" />
        ) : (
          <Bell className="h-5 w-5 text-muted-foreground" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full gradient-primary text-[10px] font-bold text-primary-foreground px-1 animate-in zoom-in-50">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 sm:w-96 rounded-xl border border-border card-3d-static overflow-hidden animate-in fade-in-0 slide-in-from-top-2 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h3 className="font-semibold text-sm text-foreground font-display">
              Notifications
              {unreadCount > 0 && (
                <span className="ml-2 text-xs text-muted-foreground">
                  ({unreadCount} unread)
                </span>
              )}
            </h3>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={markAllRead}
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <CheckCheck className="h-3.5 w-3.5 mr-1" />
                  Read all
                </Button>
              )}
              {notifications.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAll}
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Push notification banner */}
          {pushSupported && !pushSubscribed && !pushBannerDismissed && "Notification" in window && Notification.permission !== "denied" && (
            <div className="w-full flex items-center gap-2 px-4 py-2.5 text-xs bg-primary/10 text-primary border-b border-border">
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              <button
                onClick={enableNotifications}
                className="flex-1 text-left hover:underline"
              >
                Enable push notifications to get alerts even when the app is closed
              </button>
              <button
                onClick={() => {
                  localStorage.setItem("pw_push_banner_dismissed", "1");
                  setPushBannerDismissed(true);
                }}
                className="shrink-0 p-1 rounded hover:bg-primary/15 transition-colors"
                title="Dismiss"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}


          {/* List */}
          <div className="pw-scroll max-h-[400px] overflow-y-auto overscroll-contain">
            {loading && notifications.length === 0 ? (
              <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                Loading…
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
                <Bell className="h-8 w-8 opacity-30" />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => handleClick(n)}
                    className={cn(
                      "w-full text-left px-4 py-3 transition-colors hover:bg-muted/50 flex gap-3 items-start",
                      !n.is_read && "bg-primary/5"
                    )}
                  >
                    {/* Type dot */}
                    <div className="pt-1.5 shrink-0">
                      <div
                        className={cn(
                          "h-2 w-2 rounded-full",
                          typeDot[n.type] || typeDot.info,
                          !n.is_read && "ring-2 ring-primary/20"
                        )}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          className={cn(
                            "text-sm font-medium truncate",
                            n.is_read
                              ? "text-muted-foreground"
                              : "text-foreground"
                          )}
                        >
                          {n.title}
                        </p>
                        {n.link && (
                          <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground/50" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {n.message}
                      </p>
                      <p className="text-[10px] text-muted-foreground/60 mt-1">
                        {formatDistanceToNow(new Date(n.created_at), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                    {/* Mark as read */}
                    {!n.is_read && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          markAsRead(n.id);
                        }}
                        className="shrink-0 mt-1 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        title="Mark as read"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
