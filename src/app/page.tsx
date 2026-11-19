import { PublicHeader } from "@/components/public-header";
import Link from "@/components/app-link";

export default function HomePage() {
  return (
    <main className="marketing-page">
      <PublicHeader>
        <Link className="button-secondary" href="/signin">Masuk</Link>
        <Link className="button" href="/signup">Mulai</Link>
      </PublicHeader>

      <section className="marketing-hero">
        <h1>
          Profit tiap <span>order custom</span>{" "}
          terlihat sebelum uangnya habis.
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
