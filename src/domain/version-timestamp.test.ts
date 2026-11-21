import { describe, expect, it } from "vitest";
import { compareVersionTimestamps } from "@/domain/version-timestamp";

describe("compareVersionTimestamps", () => {
  it("compares timestamp precision below milliseconds", () => {
    expect(compareVersionTimestamps("2026-11-21T12:30:00.123456Z", "2026-11-21T12:30:00.123789Z")).toBe(-1);
  });

  it("compares PostgreSQL timestamp text with a space and short UTC offset", () => {
    expect(compareVersionTimestamps("2026-11-21 12:30:00.123456+00", "2026-11-21 12:30:00.123789+00")).toBe(-1);
  });

  it("compares equivalent instants across offsets", () => {
    expect(compareVersionTimestamps("2026-11-21T19:30:00.1234+07:00", "2026-11-21T12:30:00.123400Z")).toBe(0);
  });

  it("compares equivalent PostgreSQL timestamp text across offsets", () => {
    expect(compareVersionTimestamps("2026-11-21 19:30:00.1234+0700", "2026-11-21 12:30:00.123400+00")).toBe(0);
  });

  it("treats missing fractional zeroes as equivalent", () => {
    expect(compareVersionTimestamps("2026-11-21T12:30:00.1Z", "2026-11-21T12:30:00.100000Z")).toBe(0);
  });
});
