"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const onboardingSchema = z.object({
  businessName: z.string().min(2),
  businessType: z.enum(["fashion_designer", "tailor", "atelier", "other_custom_order"]),
});

export async function createBusinessAction(formData: FormData) {
  const payload = onboardingSchema.parse({
    businessName: formData.get("businessName"),
    businessType: formData.get("businessType"),
  });

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/signin");
  }

  const { error: businessError } = await supabase.rpc(
    "create_business_for_current_user",
    {
      business_name: payload.businessName,
      selected_business_type: payload.businessType,
    },
  );

  if (businessError) {
    redirect(
      `/onboarding?error=${encodeURIComponent(
        businessError.message ?? "Bisnis gagal dibuat.",
      )}`,
    );
  }

  redirect("/dashboard");
}
