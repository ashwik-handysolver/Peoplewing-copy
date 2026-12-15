const CLEANUP_VERSION = "push-only-v1";
const CLEANUP_KEY = "peoplewing:sw-cleanup-version";
const RELOAD_KEY = "peoplewing:sw-cleanup-reloaded";
const STALE_CACHE_PATTERN = /workbox|precache/i;

function isPreviewContext() {
  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  return import.meta.env.DEV || isInIframe || window.location.hostname.startsWith("id-preview--");
}

async function deleteStaleAppShellCaches() {
  if (!("caches" in window)) return false;
  const names = await caches.keys();
  const staleNames = names.filter((name) => STALE_CACHE_PATTERN.test(name));
  await Promise.all(staleNames.map((name) => caches.delete(name)));
  return staleNames.length > 0;
}

export async function initializePushServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  if (isPreviewContext()) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    await deleteStaleAppShellCaches();
    return;
  }

  try {
    const alreadyCleaned = localStorage.getItem(CLEANUP_KEY) === CLEANUP_VERSION;
    if (!alreadyCleaned) {
      const removedStaleCaches = await deleteStaleAppShellCaches();
      if (removedStaleCaches) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
      localStorage.setItem(CLEANUP_KEY, CLEANUP_VERSION);

      if (removedStaleCaches && sessionStorage.getItem(RELOAD_KEY) !== CLEANUP_VERSION) {
        sessionStorage.setItem(RELOAD_KEY, CLEANUP_VERSION);
        window.location.reload();
        return;
      }
    }

    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch (error) {
    console.error("Push service worker setup failed:", error);
  }
}