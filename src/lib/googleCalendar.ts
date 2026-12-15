import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { googleCalendarErrorMessage } from "./googleCalendarError";

const CONNECTOR_ID = "google_calendar";

export async function getGoogleCalendarConnected(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke("gcal-status");
  if (error) return false;
  return !!data?.connected;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  await supabase.functions.invoke("gcal-status", { method: "DELETE" });
}

function waitForOAuthCompletion(popup: Window) {
  return new Promise<void>((resolve, reject) => {
    let poll: number | undefined;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      if (poll !== undefined) window.clearInterval(poll);
    };
    const onMessage = (event: MessageEvent) => {
      const type = event.data?.type;
      if (
        event.origin !== window.location.origin ||
        event.source !== popup ||
        event.data?.connectorId !== CONNECTOR_ID ||
        (type !== "appUserConnectorOAuthComplete" && type !== "appUserConnectorOAuthFailed")
      ) return;
      cleanup();
      if (type === "appUserConnectorOAuthComplete") {
        resolve();
        return;
      }
      popup.close();
      reject(new Error(event.data?.reason ?? "Google sign-in failed."));
    };
    window.addEventListener("message", onMessage);
    poll = window.setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      reject(new Error("Google sign-in window closed before completion."));
    }, 500);
  });
}

export async function connectGoogleCalendar(): Promise<void> {
  // Pre-open synchronously inside the click handler so the popup is not
  // blocked after the awaited round-trip, then point it at Google.
  const popup = window.open("", "lovable-oauth", "width=600,height=720");
  if (!popup) throw new Error("Popup blocked. Allow popups and try again.");
  try {
    const { data, error } = await supabase.functions.invoke("gcal-oauth-start", {
      body: { origin: window.location.origin },
    });
    if (error) throw error;
    const completion = waitForOAuthCompletion(popup);
    popup.location.href = data.authorizationUrl;
    await completion;
  } catch (error) {
    popup.close();
    throw error;
  }
}

export interface SyncEventInput {
  title: string;
  description?: string | null;
  start_at: string;
  end_at?: string | null;
  location_type: "virtual" | "f2f";
  meeting_link?: string | null;
  venue?: string | null;
  reminder_minutes?: number;
  invitee_emails?: string[];
}

export type SyncEventResult =
  | { synced: true; reason?: never; message?: never }
  | { synced: false; reason: "not_connected" | "reconnect_required" | "failed"; message?: string };

export async function syncEventToGoogleCalendar(input: SyncEventInput): Promise<SyncEventResult> {
  const { data, error } = await supabase.functions.invoke("gcal-sync-event", { body: input });
  if (error) {
    const body = error instanceof FunctionsHttpError
      ? await error.context.json().catch(() => null)
      : null;
    return {
      synced: false,
      reason: body?.reconnectRequired ? "reconnect_required" : "failed",
      message: googleCalendarErrorMessage(body) ?? error.message,
    };
  }
  if (data?.synced) return { synced: true };
  if (data?.reconnectRequired) return { synced: false, reason: "reconnect_required" };
  if (data?.connected === false) return { synced: false, reason: "not_connected" };
  return { synced: false, reason: "failed", message: googleCalendarErrorMessage(data) };
}
