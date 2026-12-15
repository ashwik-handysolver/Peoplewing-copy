import { describe, expect, it } from "vitest";
import { gcalTemplateLink } from "../pages/member/Events";

describe("WhatsApp Google Calendar link", () => {
  const base = {
    id: "e1",
    created_by: "u1",
    title: "Team Standup",
    description: "Daily sync",
    start_at: "2026-10-21T04:30:00.000Z",
    end_at: "2026-10-21T05:30:00.000Z",
    location_type: "virtual" as const,
    meeting_link: "https://meet.example.com/abc",
    venue: null,
    visibility: "everyone" as const,
    reminder_minutes: 10,
  };

  it("uses Google's add-event template URL with UTC dates", () => {
    const link = new URL(gcalTemplateLink(base));
    expect(link.origin + link.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(link.searchParams.get("action")).toBe("TEMPLATE");
    expect(link.searchParams.get("text")).toBe("Team Standup");
    expect(link.searchParams.get("dates")).toBe("20261021T043000Z/20261021T053000Z");
  });

  it("stays lean: no description, carries the meeting link or venue", () => {
    const virtual = new URL(gcalTemplateLink(base));
    // The WhatsApp message already displays the description, so it must not be
    // percent-encoded into the URL — this is what keeps the link short.
    expect(virtual.searchParams.get("details")).toBe("https://meet.example.com/abc");
    expect(virtual.searchParams.get("details")).not.toContain("Daily sync");
    const longDescription = "Very long description ".repeat(30);
    expect(new URL(gcalTemplateLink({ ...base, description: longDescription })).search).toHaveLength(
      new URL(gcalTemplateLink(base)).search.length
    );
    expect(virtual.toString().length).toBeLessThan(200);

    const f2f = gcalTemplateLink({ ...base, location_type: "f2f", meeting_link: null, venue: "Studio 4, Pune" });
    expect(new URL(f2f).searchParams.get("location")).toBe("Studio 4, Pune");
    expect(new URL(f2f).searchParams.get("details")).toBeNull();
  });

  it("defaults a missing end time to one hour", () => {
    const link = new URL(gcalTemplateLink({ ...base, end_at: null }));
    expect(link.searchParams.get("dates")).toBe("20261021T043000Z/20261021T053000Z");
  });
});
