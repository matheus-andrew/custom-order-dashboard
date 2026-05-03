import Link from "next/link";
import { signUpAction } from "../actions";

type SignUpPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function SignUpPage({ searchParams }: SignUpPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <form className="auth-card" action={signUpAction}>
        <p className="muted">Project Ledger</p>
        <h1>Buat akun owner</h1>
        <p>
          Mulai dengan satu bisnis Free. Staff, multi-business, dan laporan
          lanjutan disiapkan sebagai fondasi Premium.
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
            placeholder="owner@studio.com"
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
            Buat Akun
          </button>
          <Link className="muted" href="/signin">
            Sudah punya akun? Masuk
          </Link>
        </div>
      </form>
    </main>
  );
}
