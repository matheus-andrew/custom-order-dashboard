import Link from "next/link";
import { signInAction } from "../actions";

type SignInPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <form className="auth-card" action={signInAction}>
        <p className="muted">Project Ledger</p>
        <h1>Masuk ke dasbor</h1>
        <p>
          Lanjutkan pencatatan proyek, pembayaran, pengeluaran, dan sisa tagihan
          atelier kamu.
        </p>

        {params.error ? (
          <p className="status status-danger">{params.error}</p>
        ) : null}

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
          <button className="button" type="submit">
            Masuk
          </button>
          <Link className="muted" href="/signup">
            Belum punya akun? Buat akun
          </Link>
        </div>
      </form>
    </main>
  );
}
