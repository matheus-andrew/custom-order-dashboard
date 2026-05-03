import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type MemberRole = "owner" | "staff";

export type CurrentBusiness = {
  id: string;
  name: string;
  currency: string;
  role: MemberRole;
};

type BusinessRow = {
  currency: string;
  id: string;
  name: string;
};

type MembershipRow = {
  business_id: string;
  role: MemberRole;
};

export async function requireCurrentBusiness(): Promise<CurrentBusiness> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/signin");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("business_members")
    .select("business_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<MembershipRow>();

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if (!membership) {
    redirect("/onboarding");
  }

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, currency")
    .eq("id", membership.business_id)
    .single<BusinessRow>();

  if (businessError) {
    throw new Error(businessError.message);
  }

  return {
    currency: business.currency,
    id: business.id,
    name: business.name,
    role: membership.role,
  };
}

export function requireOwner(business: CurrentBusiness) {
  if (business.role !== "owner") {
    redirect("/projects");
  }
}
