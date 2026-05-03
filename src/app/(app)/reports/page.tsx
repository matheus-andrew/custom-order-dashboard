import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";

export default async function ReportsPage() {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">{business.name} - owner-only</p>
          <h1>Laporan</h1>
        </div>
      </header>

      <section className="placeholder-panel">
        <h2>Premium-ready reports</h2>
        <p className="muted">
          Laporan lanjutan dan export disiapkan sebagai area Premium. Fase awal
          akan fokus pada summary yang benar dan permission owner-only.
        </p>
      </section>
    </>
  );
}
