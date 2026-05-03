"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";

const clientSchema = z.object({
  email: z.string().email().optional().or(z.literal("")),
  name: z.string().min(2, "Nama klien wajib diisi."),
  notes: z.string().optional(),
  phone: z.string().optional(),
});

export async function createClientAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = clientSchema.parse({
    email: formData.get("email"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    phone: formData.get("phone"),
  });
  const supabase = await createClient();

  const { error } = await supabase.from("clients").insert({
    business_id: business.id,
    email: payload.email || null,
    name: payload.name,
    notes: payload.notes || null,
    phone: payload.phone || null,
  });

  if (error) {
    redirect(`/clients/new?error=${encodeURIComponent(error.message)}`);
  }

  redirect("/clients");
}
