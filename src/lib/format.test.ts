import { describe, expect, it } from "vitest";
import { parseOptionalRupiahInput, parseRupiahInput } from "./format";

describe("rupiah input parsing", () => {
  it("parses formatted rupiah text into a number", () => {
    expect(parseRupiahInput("Rp 200.000")).toBe(200000);
  });

  it("keeps zero as a valid money value", () => {
    expect(parseRupiahInput("Rp 0")).toBe(0);
  });

  it("treats blank required money fields as zero for free items", () => {
    expect(parseRupiahInput("")).toBe(0);
  });

  it("keeps blank optional money fields unset", () => {
    expect(parseOptionalRupiahInput("")).toBeUndefined();
  });

  it("keeps explicit optional zero values", () => {
    expect(parseOptionalRupiahInput("Rp 0")).toBe(0);
  });
});
