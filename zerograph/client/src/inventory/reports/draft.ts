import type { Summary } from "../model";
import {
  demoProfile,
  requirements,
  type Entry,
} from "../../../supabase/functions/issue-inventory/core.ts";

// The browser schema validates scope and rate when an item enters the workspace.
export function entries(s: Summary, demo = false): Entry[] {
  return s.rows.map((r) => ({
    ...r,
    factor: { ...r.factor, scope: r.factor.scope, rate: r.factor.rate },
    ...(demo && r.note === "Illustrative activity"
      ? {
          proof: {
            kind: "estimate" as const,
            note: "Simulated monthly volume for demonstration",
          },
        }
      : {}),
  }));
}
export function example(s: Summary) {
  const rows = entries(s, true);
  const profile = demoProfile(s.year);
  profile.requirements = requirements(rows);
  profile.screening = profile.screening.map((_, i) =>
    [4, 5, 6].includes(i + 1)
      ? "Selected sample activities only"
      : "Outside the illustrative boundary. No data collected.",
  );
  return { profile, rows };
}
