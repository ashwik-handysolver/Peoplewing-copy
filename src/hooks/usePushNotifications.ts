import { useEffect, useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const PUSH_KEY_CACHE = "peoplewing:vapid-public-key";
const SUBSCRIPTION_CACHE_PREFIX = "peoplewing:push-subscription:";
const SUBSCRIPTION_CACHE_TTL = 24 * 60 * 60 * 1000;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getVapidPublicKey() {
  const cached = window.localStorage.getItem(PUSH_KEY_CACHE);
  if (cached) return cached;

  const { data, error } = await supabase.functions.invoke("send-push-notification", {
    method: "GET",
  });

  if (error || !data?.publicKey) {
    throw new Error(error?.message || "Push notification key is not available");
  }

  window.localStorage.setItem(PUSH_KEY_CACHE, data.publicKey);
  return data.publicKey as string;
}

function sameApplicationServerKey(subscription: PushSubscription, publicKey: string) {
  const activeKey = subscription.options.applicationServerKey;
  if (!activeKey) return false;

  const expected = urlBase64ToUint8Array(publicKey);
  const actual = new Uint8Array(activeKey);
  return expected.length === actual.length && expected.every((value, index) => value === actual[index]);
}

function subscriptionFingerprint(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return JSON.stringify({ endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth });
}

async function saveSubscription(userId: string, subscription: PushSubscription, force = false) {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("Invalid subscription object");
  }

  const cacheKey = `${SUBSCRIPTION_CACHE_PREFIX}${userId}`;
  const fingerprint = subscriptionFingerprint(subscription);
  if (!force) {
    try {
      const cached = JSON.parse(window.localStorage.getItem(cacheKey) || "null");
      if (cached?.fingerprint === fingerprint && cached?.expires > Date.now()) return;
    } catch {
      window.localStorage.removeItem(cacheKey);
    }
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: "user_id,endpoint" }
  );

  if (error) throw error;
  window.localStorage.setItem(cacheKey, JSON.stringify({ fingerprint, expires: Date.now() + SUBSCRIPTION_CACHE_TTL }));
}

export function usePushNotifications(enabled = true) {
  const { user } = useAuth();
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  const checkSubscription = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        setIsSubscribed(false);
        return;
      }

      const vapidPublicKey = await getVapidPublicKey();
      if (!sameApplicationServerKey(subscription, vapidPublicKey)) {
        await subscription.unsubscribe();
        if (user) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("user_id", user.id)
            .eq("endpoint", subscription.endpoint);
        }

        if (user && Notification.permission === "granted") {
          const freshSubscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey).buffer as ArrayBuffer,
          });
          await saveSubscription(user.id, freshSubscription, true);
          setIsSubscribed(true);
          return;
        }

        setIsSubscribed(false);
        return;
      }

      if (user) {
        await saveSubscription(user.id, subscription);
      }
      setIsSubscribed(true);
    } catch {
      setIsSubscribed(false);
    }
  }, [user]);

  useEffect(() => {
    const supported =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setIsSupported(supported);

    if (supported && user && enabled && Notification.permission === "granted") {
      checkSubscription();
    }
  }, [user, enabled, checkSubscription]);

  const subscribe = useCallback(async () => {
    if (!user || !isSupported) return false;

    try {
      // Request notification permission
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return false;

      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await existing.unsubscribe();
        await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", user.id)
          .eq("endpoint", existing.endpoint);
      }
      const vapidPublicKey = await getVapidPublicKey();

      // Subscribe to push
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey).buffer as ArrayBuffer,
      });

      await saveSubscription(user.id, subscription, true);

      setIsSubscribed(true);
      return true;
    } catch (err) {
      console.error("Push subscription error:", err);
      return false;
    }
  }, [user, isSupported]);

  const unsubscribe = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
        // Remove from DB
        if (user) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("user_id", user.id)
            .eq("endpoint", subscription.endpoint);
          window.localStorage.removeItem(`${SUBSCRIPTION_CACHE_PREFIX}${user.id}`);
        }
      }
      setIsSubscribed(false);
    } catch (err) {
      console.error("Unsubscribe error:", err);
    }
  }, [user]);

  return { isSupported, isSubscribed, subscribe, unsubscribe };
}
