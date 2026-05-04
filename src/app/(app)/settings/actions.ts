"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";

const addStaffSchema = z.object({
  email: z.string().email("Email staff tidak valid."),
});

const removeStaffSchema = z.object({
  memberId: z.string().uuid(),
});

export async function addStaffMemberAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const payload = addStaffSchema.parse({
    email: formData.get("email"),
  });
  const supabase = await createClient();

  const { error } = await supabase.rpc("add_staff_member_by_email", {
    staff_email: payload.email,
    target_business_id: business.id,
  });

  if (error) {
    redirect(`/settings?staffError=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/settings");
  redirect(
    `/settings?staffSuccess=${encodeURIComponent("Staff berhasil ditambahkan")}`,
  );
}

export async function removeStaffMemberAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const payload = removeStaffSchema.parse({
    memberId: formData.get("memberId"),
  });
  const supabase = await createClient();

  const { error } = await supabase.rpc("remove_staff_member", {
    target_business_id: business.id,
    target_member_id: payload.memberId,
  });

  if (error) {
    redirect(`/settings?staffError=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/settings");
  redirect(
    `/settings?staffSuccess=${encodeURIComponent("Staff berhasil dihapus")}`,
  );
}
