export function getSupabaseEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Supabase env belum lengkap. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const parsedUrl = new URL(supabaseUrl);

  if (
    parsedUrl.hostname === "supabase.com" ||
    !parsedUrl.hostname.endsWith(".supabase.co")
  ) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL harus berupa Project URL seperti https://project-ref.supabase.co, bukan URL dashboard Supabase.",
    );
  }

  return { supabaseAnonKey: supabasePublishableKey, supabaseUrl };
}

export function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
}
