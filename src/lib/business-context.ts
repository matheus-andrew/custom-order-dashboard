import { redirect } from "next/navigation";
import { cache } from "react";
import { getLedgerAccess } from "@/lib/neon/server";
import type { createClient } from "@/lib/neon/server";

export type MemberRole = "owner" | "staff";

export type CurrentBusiness = {
  id: string;
  name: string;
  currency: string;
  photo: string | null;
  userName: string | null;
  role: MemberRole;
};

type BusinessRow = {
  currency: string;
  id: string;
  name: string;
  photo_data: string | null;
};

type MembershipRow = {
  business_id: string;
  role: MemberRole;
};

type BusinessAccess = { business: CurrentBusiness; ledger: Awaited<ReturnType<typeof createClient>> }
  | { redirectTo: string; status: 401 | 403 };

export const getCurrentBusinessAccess = cache(async (): Promise<BusinessAccess> => {
  const access = await getLedgerAccess();
  if ("redirectTo" in access) return access;
  const { ledger, profileId } = access;

  const { data: membership, error: membershipError } = await ledger
    .from("business_members")
    .select("business_id, role")
    .eq("user_id", profileId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<MembershipRow>();

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if (!membership) {
    return { redirectTo: "/onboarding", status: 403 } as const;
  }

  const { data: business, error: businessError } = await ledger
    .from("businesses")
    .select("id, name, currency, photo_data")
    .eq("id", membership.business_id)
    .single<BusinessRow>();

  if (businessError) {
    throw new Error(businessError.message);
  }

  return {
    business: {
      currency: business.currency,
      id: business.id,
      name: business.name,
      photo: business.photo_data,
      userName: access.userName,
      role: membership.role,
    },
    ledger,
  };
});

export async function requireCurrentBusiness(): Promise<CurrentBusiness> {
  const access = await getCurrentBusinessAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);
  return access.business;
}

export function requireOwner(business: CurrentBusiness) {
  if (business.role !== "owner") {
    redirect("/projects");
  }
}
