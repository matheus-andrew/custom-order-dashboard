import { describe, expect, it } from "vitest";
import { compareVersionTimestamps } from "@/domain/version-timestamp";

describe("compareVersionTimestamps", () => {
  it("compares timestamp precision below milliseconds", () => {
    expect(compareVersionTimestamps("2026-11-21T12:30:00.123456Z", "2026-11-21T12:30:00.123789Z")).toBe(-1);
  });

  it("compares equivalent instants across offsets", () => {
    expect(compareVersionTimestamps("2026-11-21T19:30:00.1234+07:00", "2026-11-21T12:30:00.123400Z")).toBe(0);
  });

  it("treats missing fractional zeroes as equivalent", () => {
    expect(compareVersionTimestamps("2026-11-21T12:30:00.1Z", "2026-11-21T12:30:00.100000Z")).toBe(0);
  });
});
