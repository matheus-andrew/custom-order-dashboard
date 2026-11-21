import { describe, expect, it, vi } from "vitest";
import { readMaterials } from "./snapshot";
import type { createClient } from "@/lib/neon/server";

vi.mock("server-only", () => ({}));

describe("materials snapshot", () => {
  it("scopes every read to the business and calculates stock totals on the server", async () => {
    const filters: Array<[string, string, unknown]> = [];
    const data: Record<string, unknown[]> = {
      material_items: [{ id: "sku" }],
      material_stock_balances: [{ total_value: "500", available_quantity: "2" }, { total_value: "100", available_quantity: "0" }],
      material_stock_purchases: [], projects: [], project_material_needs: [],
    };
    const ledger = { from(table: string) {
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { filters.push([table, column, value]); return query; },
        order: () => query,
        limit: () => query,
        returns: async () => ({ data: data[table], error: null }),
      };
      return query;
    } } as unknown as Awaited<ReturnType<typeof createClient>>;
    const result = await readMaterials("business-a", ledger);
    expect(filters).toHaveLength(5);
    expect(filters.every(([, column, value]) => column === "business_id" && value === "business-a")).toBe(true);
    expect(result).toMatchObject({ totalStockValue: 600, totalAvailableSkus: 1 });
  });
});
