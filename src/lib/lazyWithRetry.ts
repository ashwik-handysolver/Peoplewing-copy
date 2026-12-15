import { lazy, ComponentType } from "react";

// Wrap React.lazy so that a failed dynamic import (typically a stale chunk
// after a new deploy) triggers a single hard reload instead of showing a
// blank screen. Guarded by sessionStorage to avoid reload loops.
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    const key = "lovable:chunk-reload";
    try {
      const mod = await factory();
      sessionStorage.removeItem(key);
      return mod;
    } catch (err: any) {
      const msg = String(err?.message ?? err ?? "");
      const isChunkErr =
        err?.name === "ChunkLoadError" ||
        /Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|dynamically imported module/i.test(
          msg,
        );
      if (isChunkErr && !sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        window.location.reload();
        // Return a never-resolving promise; the reload takes over.
        return new Promise(() => {}) as never;
      }
      throw err;
    }
  });
}
