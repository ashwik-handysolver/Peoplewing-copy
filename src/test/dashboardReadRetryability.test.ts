import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A read that has already started cannot be rebuilt, so it fails on the first
// transient 503 instead of retrying. Every dashboard read must therefore be
// handed to the retry helper as a factory: () => supabase.from(...).
const PAGES = [
  "src/pages/member/MemberDashboard.tsx",
  "src/pages/hr/HRDashboard.tsx",
];

describe("dashboard reads stay retryable", () => {
  for (const page of PAGES) {
    it(`${page} never passes an already-started read`, () => {
      const source = readFileSync(page, "utf8");
      // A started read may be wrapped in extra parentheses, so allow those too.
      expect(source).not.toMatch(/(?:dashboardRequest|safeDashboardQuery)(?:<[^>]*>)?\(\s*\(?\s*\(?\s*(?:supabase|get[A-Z])/);
      expect(source).toMatch(/(?:dashboardRequest|safeDashboardQuery)(?:<[^>]*>)?\(\s*\(\)\s*=>/);
    });
  }
});
