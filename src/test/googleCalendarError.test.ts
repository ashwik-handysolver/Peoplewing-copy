import { describe, expect, it } from "vitest";
import { googleCalendarErrorMessage } from "../lib/googleCalendarError";

describe("Google Calendar failures", () => {
  it("extracts Google's permission error", () => {
    expect(googleCalendarErrorMessage({ error: { message: "Insufficient Permission" } })).toBe("Insufficient Permission");
  });
  it("extracts the edge function's safe error", () => {
    expect(googleCalendarErrorMessage({ error: "Google Calendar API has not been enabled" })).toBe("Google Calendar API has not been enabled");
  });
  it("does not expose arbitrary fields or raw response text", () => {
    expect(googleCalendarErrorMessage({ details: "private response" })).toBeUndefined();
    expect(googleCalendarErrorMessage("raw response")).toBeUndefined();
  });
});