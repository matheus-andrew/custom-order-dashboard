"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getLedgerAccess } from "@/lib/neon/server";
import { withProfileTransaction } from "@/lib/neon/database";

const onboardingSchema = z.object({
  requestId: z.uuid(),
  businessName: z.string().trim().min(2).max(80),
  businessType: z.enum(["fashion_designer", "tailor", "atelier", "other_custom_order"]),
});

export async function createBusinessOnceAction(formData: FormData) {
  const parsed = onboardingSchema.safeParse({
    requestId: formData.get("requestId"),
    businessName: formData.get("businessName"),
    businessType: formData.get("businessType"),
  });
  if (!parsed.success) return { ok: false as const, error: "Periksa nama dan tipe bisnis.", uncertain: false };

  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);

  try {
    const businessId = await withProfileTransaction(access.profileId, async (database) => {
      const requestKey = `${access.profileId}:${parsed.data.requestId}:business-create`;
      await database.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [requestKey]);

      const existing = await database.query(
        "select id, name, business_type from public.businesses where id=$1 and owner_user_id=$2 for update",
        [parsed.data.requestId, access.profileId],
      );
      if (existing.rows[0]) {
        const current = existing.rows[0];
        if (current.name !== parsed.data.businessName || current.business_type !== parsed.data.businessType) {
          throw new Error("REQUEST_ID_REUSED");
        }
        return current.id as string;
      }

      const profile = await database.query("select id from public.profiles where id=$1", [access.profileId]);
      if (!profile.rows.length) throw new Error("Profil pengguna tidak ditemukan.");

      const inserted = await database.query(
        "insert into public.businesses (id, owner_user_id, name, business_type, currency) values ($1,$2,$3,$4,'IDR') returning id",
        [parsed.data.requestId, access.profileId, parsed.data.businessName, parsed.data.businessType],
      );
      const businessId = inserted.rows[0].id as string;
      await database.query(
        "insert into public.business_members (business_id, user_id, role) values ($1,$2,'owner')",
        [businessId, access.profileId],
      );
      const plan = await database.query("select id from public.plans where slug='free' limit 1");
      if (plan.rows[0]) {
        await database.query(
          "insert into public.subscriptions (business_id, plan_id, status) values ($1,$2,'active')",
          [businessId, plan.rows[0].id],
        );
      }
      return businessId;
    });

    revalidatePath("/", "layout");
    return { ok: true as const, businessId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database error";
    if (message === "REQUEST_ID_REUSED" || message.includes("businesses_pkey")) {
      return { ok: false as const, conflict: true as const, uncertain: false as const, error: "Permintaan ini sudah digunakan untuk detail bisnis berbeda. Muat onboarding terbaru." };
    }
    return { ok: false as const, uncertain: true as const, error: "Status pembuatan bisnis belum dapat dipastikan. Coba simpan ulang dengan isian yang sama." };
  }
}
