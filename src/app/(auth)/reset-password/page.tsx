import { PublicHeader } from "@/components/public-header";
import { ActionForm } from "@/components/action-form";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import Link from "@/components/app-link";
import { requestPasswordReset, resetPassword } from "../actions";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string; sent?: string }>;
}) {
  const { token, error, sent } = await searchParams;
  return (
    <main className="auth-page">
      <PublicHeader />
      <ActionForm className="auth-card" action={token ? resetPassword : requestPasswordReset} blocking={false}>
        <h1>{token ? "Buat password baru" : "Reset password"}</h1>
        {error && <p className="status status-danger">Reset gagal. Minta tautan baru.</p>}
        {sent && <p>Jika email terdaftar, cek kotak masuk untuk tautan reset.</p>}
        {token ? (
          <>
            <input name="token" type="hidden" value={token} />
            <label htmlFor="password">Password baru</label>
            <input className="input" id="password" name="password" type="password" minLength={8} required />
          </>
        ) : (
          <>
            <label htmlFor="email">Email</label>
            <input className="input" id="email" name="email" type="email" required />
          </>
        )}
        <PendingSubmitButton className="button" pendingLabel={token ? "Menyimpan…" : "Mengirim…"}>{token ? "Simpan" : "Kirim tautan reset"}</PendingSubmitButton>
        <Link href="/signin">Kembali ke halaman masuk</Link>
      </ActionForm>
    </main>
  );
}
