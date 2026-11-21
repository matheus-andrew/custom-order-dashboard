import { PublicHeader } from "@/components/public-header";
import { ActionForm } from "@/components/action-form";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import Link from "@/components/app-link";
import { resendVerificationAction, verifyEmailAction } from "../actions";

type CheckEmailPageProps = {
  searchParams: Promise<{
    email?: string;
    error?: string;
    sent?: string;
  }>;
};

export default async function CheckEmailPage({
  searchParams,
}: CheckEmailPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <PublicHeader />
      <section className="auth-card">
        <p className="muted">Konfirmasi email</p>
        <h1>Cek email kamu</h1>
        <p>
          Masukkan kode verifikasi yang dikirim ke {params.email ?? "email kamu"}.
        </p>
        {params.error && <p className="status status-danger">Kode tidak dapat diverifikasi. Coba lagi.</p>}
        {params.sent && <p>Kode baru dikirim.</p>}
        {params.email && (
          <>
            <ActionForm action={verifyEmailAction} className="field" blocking={false}>
              <input type="hidden" name="email" value={params.email} />
              <label htmlFor="otp">Kode verifikasi</label>
              <input className="input" id="otp" name="otp" inputMode="numeric" pattern="[0-9]{6}" required />
              <PendingSubmitButton className="button" pendingLabel="Memverifikasi…">Verifikasi</PendingSubmitButton>
            </ActionForm>
            <ActionForm action={resendVerificationAction} blocking={false}>
              <input type="hidden" name="email" value={params.email} />
              <PendingSubmitButton className="button-secondary" pendingLabel="Mengirim…">Kirim ulang kode</PendingSubmitButton>
            </ActionForm>
          </>
        )}
        <div className="form-actions">
          <Link className="button" href="/signin">
            Masuk Setelah Konfirmasi
          </Link>
          <Link className="muted" href="/signup">
            Pakai email lain
          </Link>
        </div>
      </section>
    </main>
  );
}
