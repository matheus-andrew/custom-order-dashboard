"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { getNeonAuth } from "@/lib/neon/auth";
import { createClient } from "@/lib/neon/server";
import { deleteCurrentAccount } from "@/lib/neon/account-deletion";

const deletionSchema = z.object({
  password: z.string().min(1).max(1024),
  businesses: z.array(z.object({ id: z.uuid(), name: z.string() })),
  confirmation: z.string(),
});

export async function deleteAccountAction(
  confirmedBusinesses: unknown,
  _previous: string | null,
  formData: FormData,
): Promise<string> {
  const input = deletionSchema.safeParse({
    password: formData.get("password"),
    businesses: confirmedBusinesses,
    confirmation: formData.get("confirmation") ?? "",
  });
  if (!input.success) return "Masukkan kata sandi untuk menghapus akun.";
  const { password, businesses, confirmation } = input.data;
  if (businesses.length && confirmation.trim() !== "HAPUS BISNIS") {
    return "Ketik HAPUS BISNIS untuk mengonfirmasi.";
  }

  let result;
  try {
    result = await deleteCurrentAccount(password, businesses);
  } catch (error) {
    if (error instanceof Error && "digest" in error) throw error;
    return "Permintaan belum dapat diproses. Coba lagi.";
  }

  if (result === "password") return "Kata sandi salah atau sesi telah berakhir.";
  if (result === "unavailable") return "Penghapusan akun belum tersedia.";
  if (result === "changed") {
    revalidatePath("/settings");
    return "Daftar bisnis berubah atau penghapusan sudah dimulai. Tinjau kembali Pengaturan.";
  }

  await getNeonAuth().signOut().catch(() => undefined);
  revalidatePath("/", "layout");
  redirect(`/signin?deletion=${result}`);
}

type AccountNameResult = { name: string; error?: never } | { name?: never; error: string };

export async function updateAccountNameAction(
  _previous: AccountNameResult | null,
  formData: FormData,
): Promise<AccountNameResult> {
  await requireCurrentBusiness();
  const name = z.string().trim().min(2).max(80).safeParse(formData.get("name"));
  if (!name.success) return { error: "Nama pengguna harus 2–80 karakter." };

  const { error } = await getNeonAuth().updateUser({ name: name.data });
  if (error) return { error: "Nama pengguna gagal disimpan. Coba lagi." };

  revalidatePath("/", "layout");
  return { name: name.data };
}

const addStaffSchema = z.object({
  email: z.string().email("Email staff tidak valid."),
});

const removeStaffSchema = z.object({
  memberId: z.string().uuid(),
});

export async function renameBusinessAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const name = z.string().trim().min(2).safeParse(formData.get("businessName"));
  if (!name.success) {
    return "Nama bisnis minimal 2 karakter.";
  }

  const ledger = await createClient();
  const { error } = await ledger
    .from("businesses")
    .update({ name: name.data })
    .eq("id", business.id)
    .select("id")
    .single();

  if (error) return "Nama bisnis gagal disimpan. Coba lagi.";

  revalidatePath("/", "layout");
  return null;
}

export async function saveBusinessPhoto(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0 || file.size > 384_000) {
    return { error: "Gambar tidak dapat digunakan. Pilih gambar lain." };
  }

  let photo: string;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 512 * 512 });
    const metadata = await image.metadata();
    if (!["webp", "png", "jpeg"].includes(metadata.format ?? "")) {
      return { error: "Gunakan gambar JPG, PNG, atau WebP." };
    }
    const bytes = await image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer();
    photo = "data:image/webp;base64," + bytes.toString("base64");
  } catch {
    return { error: "Gambar tidak dapat dibaca. Pilih gambar lain." };
  }

  const ledger = await createClient();
  const { error } = await ledger.from("businesses").update({ photo_data: photo })
    .eq("id", business.id).select("id").single();
  if (error) return { error: "Foto gagal disimpan. Coba lagi." };

  revalidatePath("/", "layout");
  return { photo };
}

export async function addStaffMemberAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const payload = addStaffSchema.parse({
    email: formData.get("email"),
  });
  const ledger = await createClient();

  const { error } = await ledger.rpc("add_staff_member_by_email", {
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
  const ledger = await createClient();

  const { error } = await ledger.rpc("remove_staff_member", {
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
