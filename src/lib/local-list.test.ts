import { describe, expect, it } from "vitest";
import { compareLocaleText, compareNullableDate, searchListItems } from "./local-list";

describe("local list helpers", () => {
  it("searches trimmed, case-insensitive text across the provided fields", () => {
    const items = [
      { email: "studio@example.com", name: "Abigail Melvira" },
      { email: "hello@example.com", name: "Maya" },
    ];

    expect(searchListItems(items, "  STUDIO ", (item) => [item.name, item.email])).toEqual([items[0]]);
    expect(searchListItems(items, " ", (item) => [item.name])).toEqual(items);
  });

  it("sorts Indonesian names without case differences affecting order", () => {
    expect(["maya", "Abigail"].sort(compareLocaleText)).toEqual(["Abigail", "maya"]);
  });

  it("keeps missing dates after dated rows in either stable date comparison", () => {
    expect(compareNullableDate("2026-11-01", null)).toBeLessThan(0);
    expect(compareNullableDate(null, "2026-11-01")).toBeGreaterThan(0);
    expect(compareNullableDate(null, null)).toBe(0);
  });
});
