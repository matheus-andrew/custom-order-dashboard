import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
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
  const supabase = await createClient();
  const { data: clients, error } = await supabase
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
          <table className={`data-table ${styles.table}`}>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Kontak</th>
                <th>Dibuat</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.id}>
                  <td>
                    <div className={styles.identity}>
                      <strong>{client.name}</strong>
                      <Link
                        aria-label={`Lihat profil ${client.name}`}
                        className="button-secondary compact-button"
                        href={`/clients/${client.id}`}
                      >
                        Lihat profil
                      </Link>
                    </div>
                  </td>
                  <td>
                    <div>{client.phone || "-"}</div>
                    <p className="muted">{client.email || "Email belum diisi"}</p>
                  </td>
                  <td>{new Date(client.created_at).toLocaleDateString("id-ID")}</td>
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
