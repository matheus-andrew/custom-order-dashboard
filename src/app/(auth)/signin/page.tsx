import { PublicHeader } from "@/components/public-header";
import { ActionForm } from "@/components/action-form";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import Link from "@/components/app-link";
import { signInAction } from "../actions";

type SignInPageProps = {
  searchParams: Promise<{
    error?: string;
    deletion?: string;
  }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <PublicHeader />
      <ActionForm className="auth-card" action={signInAction} changesSession blocking={false}>
        <h1>Masuk ke Project Ledger</h1>
        <p>
          Lanjutkan pencatatan proyek, pembayaran, pengeluaran, dan sisa tagihan
          atelier kamu.
        </p>

        {params.error ? (
          <p className="status status-danger">{params.error}</p>
        ) : null}
        {params.deletion === "done" && (
          <p className="status status-success" role="status">Akun berhasil dihapus.</p>
        )}
        {params.deletion === "pending" && (
          <p className="status status-warning" role="status">Penghapusan akun sedang diproses.</p>
        )}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            className="input"
            id="email"
            name="email"
            placeholder="nama@email.com"
            required
            type="email"
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            className="input"
            id="password"
            minLength={8}
            name="password"
            required
            type="password"
          />
        </div>

        <div className="form-actions">
          <PendingSubmitButton className="button" pendingLabel="Memeriksa akun…">Masuk</PendingSubmitButton>
          <Link className="muted" href="/signup">
            Belum punya akun? Buat akun
          </Link>
          <Link className="muted" href="/reset-password">
            Lupa password?
          </Link>
        </div>
      </ActionForm>
    </main>
  );
}
