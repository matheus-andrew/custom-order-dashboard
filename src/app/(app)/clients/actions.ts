"use server";

import { revalidatePath } from "next/cache";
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

const updateClientSchema = clientSchema.extend({
  clientId: z.string().uuid(),
});

export async function updateClientAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  const payload = updateClientSchema.parse({
    clientId: formData.get("clientId"),
    email: formData.get("email"),
    name: formData.get("name"),
    notes: formData.get("notes"),
    phone: formData.get("phone"),
  });
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({
      email: payload.email || null,
      name: payload.name,
      notes: payload.notes || null,
      phone: payload.phone || null,
    })
    .eq("business_id", business.id)
    .eq("id", payload.clientId);

  if (error) {
    redirect(
      `/clients/${payload.clientId}/edit?error=${encodeURIComponent(
        error.message,
      )}`,
    );
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${payload.clientId}`);
  redirect(`/clients/${payload.clientId}`);
}
