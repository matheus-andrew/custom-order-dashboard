import Link from "next/link";

type CheckEmailPageProps = {
  searchParams: Promise<{
    email?: string;
  }>;
};

export default async function CheckEmailPage({
  searchParams,
}: CheckEmailPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="muted">Konfirmasi email</p>
        <h1>Cek email kamu</h1>
        <p>
          Supabase meminta konfirmasi email sebelum akun bisa login. Buka link
          konfirmasi yang dikirim ke {params.email ?? "email kamu"}, lalu masuk
          lagi.
        </p>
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
