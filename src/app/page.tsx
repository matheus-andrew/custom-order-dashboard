import Link from "next/link";

export default function HomePage() {
  return (
    <main className="marketing-page">
      <nav className="marketing-nav" aria-label="Navigasi utama">
        <strong>Project Ledger</strong>
        <div className="button-row">
          <Link className="button-secondary" href="/signin">
            Masuk
          </Link>
          <Link className="button" href="/signup">
            Mulai
          </Link>
        </div>
      </nav>

      <section className="marketing-hero">
        <h1>
          Profit tiap <span className="highlight-violet">order custom</span>{" "}
          terlihat sebelum uangnya <span className="highlight-mint">habis</span>.
        </h1>
        <p>
          Project Ledger membantu fashion designer, tailor, dan atelier mencatat
          quote, deposit, biaya produksi, sisa tagihan, dan laba aktual dalam
          satu alur proyek.
        </p>
        <div className="button-row">
          <Link className="button" href="/signup">
            Buat Akun
          </Link>
          <Link className="button-secondary" href="/signin">
            Saya Sudah Punya Akun
          </Link>
        </div>
      </section>
    </main>
  );
}
