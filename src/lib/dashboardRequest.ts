type ReadFactory<T> = () => PromiseLike<T>;

/** Fired when a read fails for a transient (network/upstream) reason. */
export const BACKEND_FAILURE_EVENT = "pw:backend-read-failed";

function transientReadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const detail = error as { status?: number; code?: string; message?: string };
  if (detail.status && [500, 502, 503, 504].includes(detail.status)) return true;
  if (detail.code && ["PGRST000", "PGRST001", "PGRST002"].includes(detail.code)) return true;
  return /failed to fetch|fetch failed|networkerror|network request failed/i.test(detail.message || "");
}

/** Retry only explicitly rebuildable reads, never writes, auth refreshes or settled promises. */
export async function dashboardRequest<T>(request: PromiseLike<T> | ReadFactory<T>, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt++) {
    try {
      return await readOnce(typeof request === "function" ? request() : request, Math.max(1, deadline - Date.now()));
    } catch (error) {
      // Lets the health watchdog probe only after a real read has failed.
      const timedOut = /timed out/i.test((error as { message?: string })?.message || "");
      if ((transientReadError(error) || timedOut) && typeof window !== "undefined") {
        window.dispatchEvent(new Event(BACKEND_FAILURE_EVENT));
      }
      if (typeof request !== "function" || attempt >= 2 || !transientReadError(error)) throw error;
      const delay = [600, 1500][attempt] + Math.floor(Math.random() * 400);
      if (Date.now() + delay >= deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

async function readOnce<T>(request: PromiseLike<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const abortable = request as PromiseLike<T> & { abortSignal?: (signal: AbortSignal) => PromiseLike<T> };
  const read = abortable.abortSignal ? abortable.abortSignal(controller.signal) : request;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      Promise.resolve(read),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Dashboard request timed out"));
          controller.abort();
        }, timeoutMs);
      }),
    ]);
    if (result && typeof result === "object" && "error" in result && result.error) {
      const detail = result as { status?: number; error: { status?: number; code?: string; message?: string } };
      throw Object.assign(new Error("Dashboard data unavailable"), {
        status: detail.status ?? detail.error.status,
        code: detail.error.code,
        message: /failed to fetch|fetch failed|networkerror|network request failed/i.test(detail.error.message || "")
          ? "Dashboard data unavailable: network request failed" : "Dashboard data unavailable",
      });
    }
    return result;
  } finally {
    if (timer) clearTimeout(timer);
  }
}