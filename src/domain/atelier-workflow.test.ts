import { describe, expect, it } from "vitest";
import { calculateChecklistProgress } from "./atelier-workflow";

describe("atelier workflow helpers", () => {
  it("calculates checklist progress while ignoring skipped tasks", () => {
    expect(
      calculateChecklistProgress([
        { status: "done" },
        { status: "in_progress" },
        { status: "pending" },
        { status: "skipped" },
      ]),
    ).toEqual({
      done: 1,
      percent: 33,
      total: 3,
    });
  });

  it("returns zero progress for an empty checklist", () => {
    expect(calculateChecklistProgress([])).toEqual({
      done: 0,
      percent: 0,
      total: 0,
    });
  });
});
