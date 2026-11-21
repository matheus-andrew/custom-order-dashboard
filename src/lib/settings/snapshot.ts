import "server-only";
import type { CurrentBusiness } from "@/lib/business-context";
import type { createClient } from "@/lib/neon/server";
import { listBusinessesForAccountDeletion, type OwnedBusiness } from "@/lib/neon/account-deletion";

type SubscriptionRow = { plans: { active_project_limit: number | null; business_limit: number | null; name: string; slug: string; staff_limit: number | null } | null; status: string };
type BusinessMemberRow = { created_at: string; display_name: string | null; email: string; member_id: string; role: "owner" | "staff"; user_id: string };
type VersionedBusiness = { name: string; currency: string; photo_data: string | null; xmin: string };
export type SettingsSnapshot = { business: CurrentBusiness; businessVersion: string | null; subscription: SubscriptionRow | null; members: BusinessMemberRow[]; ownedBusinesses: OwnedBusiness[] | null };

export async function readSettings(business: CurrentBusiness, ledger: Awaited<ReturnType<typeof createClient>>): Promise<SettingsSnapshot> {
  const [ownedBusinesses, subscription, members, profile] = await Promise.all([
    listBusinessesForAccountDeletion(),
    business.role === "owner" ? ledger.from("subscriptions")
      .select("status, plans(slug, name, active_project_limit, business_limit, staff_limit)")
      .eq("business_id", business.id).maybeSingle<SubscriptionRow>() : Promise.resolve({ data: null, error: null }),
    business.role === "owner" ? ledger.rpc("list_business_members", { target_business_id: business.id }) : Promise.resolve({ data: null, error: null }),
    business.role === "owner" ? ledger.from("businesses").select("name, currency, photo_data, xmin")
      .eq("id", business.id).maybeSingle<VersionedBusiness>() : Promise.resolve({ data: null, error: null }),
  ]);
  if (subscription.error || members.error || profile.error || (business.role === "owner" && !profile.data)) throw new Error("Settings snapshot unavailable");
  const currentBusiness = profile.data ? { ...business, name: profile.data.name, currency: profile.data.currency, photo: profile.data.photo_data } : business;
  return { business: currentBusiness, businessVersion: profile.data?.xmin ?? null, subscription: subscription.data, members: (members.data ?? []) as BusinessMemberRow[], ownedBusinesses };
}
