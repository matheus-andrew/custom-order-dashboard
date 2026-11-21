import "server-only";
import { withProfileTransaction } from "@/lib/neon/database";

/** Roll out the new form only when the matching database migration exists. */
export async function stockPurchaseRetryAvailable(profileId: string): Promise<boolean> {
  return withProfileTransaction(profileId, async (database) => {
    const { rows } = await database.query<{ available: boolean }>(
      "select to_regprocedure('public.record_material_stock_purchase_once(uuid,uuid,numeric,numeric,text,date,text)') is not null as available",
    );
    return rows[0].available;
  });
}
