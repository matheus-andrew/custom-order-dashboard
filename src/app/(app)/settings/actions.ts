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

type CurrentBusinessProfile = { name: string; photo_data: string | null; xmin: string };
async function currentBusinessProfile(ledger: Awaited<ReturnType<typeof createClient>>, id: string) {
  const current = await ledger.from("businesses").select("name, photo_data, xmin").eq("id", id).maybeSingle<CurrentBusinessProfile>();
  if (current.error) return { ok: false as const, error: "Profil terbaru belum dapat dimuat. Coba lagi." };
  return { ok: false as const, conflict: true as const, current: current.data ?? undefined,
    error: current.data ? "Profil bisnis sudah berubah. Periksa data terbaru sebelum menyimpan." : "Profil bisnis tidak lagi tersedia." };
}

export async function renameBusinessAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const name = z.string().trim().min(2).safeParse(formData.get("businessName"));
  const version = z.string().regex(/^\d+$/).safeParse(formData.get("version"));
  if (!name.success || !version.success) return { ok: false as const, error: "Periksa nama dan versi profil bisnis." };

  const ledger = await createClient();
  const { data, error } = await ledger
    .from("businesses")
    .update({ name: name.data })
    .eq("id", business.id)
    .eq("xmin", version.data)
    .select("xmin")
    .maybeSingle<{ xmin: string }>();

  if (error) return { ok: false as const, error: "Nama bisnis gagal disimpan. Coba lagi." };
  if (!data) return currentBusinessProfile(ledger, business.id);

  revalidatePath("/", "layout");
  return { ok: true as const, version: data.xmin };
}

export async function saveBusinessPhoto(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const version = z.string().regex(/^\d+$/).safeParse(formData.get("version"));
  if (!version.success) return { ok: false as const, error: "Versi profil bisnis tidak tersedia. Muat ulang halaman." };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0 || file.size > 384_000) {
    return { ok: false as const, error: "Gambar tidak dapat digunakan. Pilih gambar lain." };
  }

  let photo: string;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 512 * 512 });
    const metadata = await image.metadata();
    if (!["webp", "png", "jpeg"].includes(metadata.format ?? "")) {
      return { ok: false as const, error: "Gunakan gambar JPG, PNG, atau WebP." };
    }
    const bytes = await image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer();
    photo = "data:image/webp;base64," + bytes.toString("base64");
  } catch {
    return { ok: false as const, error: "Gambar tidak dapat dibaca. Pilih gambar lain." };
  }

  const ledger = await createClient();
  const { data, error } = await ledger.from("businesses").update({ photo_data: photo })
    .eq("id", business.id).eq("xmin", version.data).select("xmin").maybeSingle<{ xmin: string }>();
  if (error) return { ok: false as const, error: "Foto gagal disimpan. Coba lagi." };
  if (!data) return currentBusinessProfile(ledger, business.id);

  revalidatePath("/", "layout");
  return { ok: true as const, photo, version: data.xmin };
}

export async function addStaffMemberAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const parsed = addStaffSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) return { ok: false, error: "Email staf tidak valid." };
  const payload = parsed.data;
  const ledger = await createClient();

  const { error } = await ledger.rpc("add_staff_member_by_email", {
    staff_email: payload.email,
    target_business_id: business.id,
  });

  if (error) {
    const known = ["Staff harus sign up terlebih dahulu", "Owner sudah terdaftar di bisnis ini"];
    return { ok: false, error: known.includes(error.message) ? error.message : "Staf belum dapat ditambahkan. Periksa koneksi dan coba lagi." };
  }

  revalidatePath("/settings");
  return { ok: true };
}

export async function removeStaffMemberAction(formData: FormData) {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const parsed = removeStaffSchema.safeParse({
    memberId: formData.get("memberId"),
  });
  if (!parsed.success) return { ok: false, error: "Anggota staf tidak valid." };
  const payload = parsed.data;
  const ledger = await createClient();

  const { error } = await ledger.rpc("remove_staff_member", {
    target_business_id: business.id,
    target_member_id: payload.memberId,
  });

  if (error) {
    if (error.message === "Staff member not found") {
      const existing = await ledger.from("business_members").select("id, role")
        .eq("business_id", business.id).eq("id", payload.memberId).maybeSingle<{ id: string; role: string }>();
      if (!existing.error && !existing.data) {
        revalidatePath("/settings");
        return { ok: true };
      }
    }
    return { ok: false, error: "Penghapusan staf belum dapat dipastikan. Periksa koneksi dan coba lagi." };
  }

  revalidatePath("/settings");
  return { ok: true };
}
