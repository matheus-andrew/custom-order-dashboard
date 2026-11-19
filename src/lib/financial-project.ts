import { createClient } from "@/lib/neon/server";

export async function isFinanciallyTrackedProject(
  ledger: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  projectId: string,
) {
  const { data, error } = await ledger
    .from("projects")
    .select("id")
    .eq("business_id", businessId)
    .eq("id", projectId)
    .eq("financial_tracking_enabled", true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return Boolean(data);
}
