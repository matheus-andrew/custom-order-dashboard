import { describe, expect, it } from "vitest";
import { picColorForRole, picColors } from "./pic-colors";

describe("calendar PIC colors", () => {
  it("assigns distinct colors independently of role order and casing", () => {
    const roles = ["Pattern Maker", "Stock Person", "Beader", "Designer", "Sewer"];
    const colors = picColors(roles);
    expect(new Set(colors.values()).size).toBe(roles.length);
    expect(picColorForRole(colors, "Pattern Maker")).not.toBe(picColorForRole(colors, "Stock Person"));
    expect(picColors([...roles].reverse())).toEqual(colors);
    expect(picColorForRole(colors, " pattern maker ")).toBe(picColorForRole(colors, "Pattern Maker"));
    expect(picColorForRole(colors, null)).toBeUndefined();
  });
});
