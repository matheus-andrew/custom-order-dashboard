import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import Link from "@/components/app-link";
import styles from "./clients.module.css";

type ClientRow = {
  created_at: string;
  email: string | null;
  id: string;
  name: string;
  phone: string | null;
};

export default async function ClientsPage() {
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const { data: clients, error } = await ledger
    .from("clients")
    .select("id, name, phone, email, created_at")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .returns<ClientRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className={`page-header ${styles.header}`}>
        <h1>Klien</h1>
        <Link className="button" href="/clients/new">
          Klien Baru
        </Link>
      </header>

      <section className="table-shell">
        {clients.length > 0 ? (
          <table className={`data-table ${styles.table}`} role="table">
            <thead className={styles.tableHead} role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Nama</th>
                <th scope="col" role="columnheader">Kontak</th>
                <th scope="col" role="columnheader">Dibuat</th>
                <th scope="col" role="columnheader" className={styles.actions}>Aksi</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {clients.map((client) => (
                <tr key={client.id} className={styles.clientRow} role="row">
                  <td className={styles.name} role="cell"><strong>{client.name}</strong></td>
                  <td className={styles.contact} role="cell">
                    <div>{client.phone || "Nomor belum diisi"}</div>
                    <div className={styles.email}>{client.email || "Email belum diisi"}</div>
                  </td>
                  <td className={styles.date} role="cell">
                    <span className={styles.dateLabel} aria-hidden="true">Dibuat </span>
                    {new Date(client.created_at).toLocaleDateString("id-ID")}
                  </td>
                  <td className={styles.actions} role="cell">
                    <Link
                      aria-label={`Lihat profil ${client.name}`}
                      className={`button-secondary ${styles.profileLink}`}
                      href={`/clients/${client.id}`}
                    >
                      Lihat profil
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h2>Belum ada klien</h2>
            <p className="muted">
              Mulai dari database klien supaya satu pelanggan bisa punya banyak
              proyek custom dari waktu ke waktu.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
