"use client";

import { useState } from "react";
import Link from "@/components/app-link";
import { LocalListToolbar } from "@/components/local-list-toolbar";
import { useSessionResource } from "@/components/session-resource-provider";
import type { ClientListSnapshot } from "@/domain/client-snapshot";
import { compareLocaleText, searchListItems } from "@/lib/local-list";
import styles from "./clients.module.css";

export default function ClientsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<ClientListSnapshot>("/api/clients");
  const clients = data ?? [];
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState("newest");
  const matchingClients = searchListItems(clients, query, (client) => [client.name, client.email, client.phone]);
  const visibleClients = [...matchingClients].sort((left, right) => {
    if (sortMode === "name") return compareLocaleText(left.name, right.name);
    const direction = sortMode === "oldest" ? 1 : -1;
    return direction * left.created_at.localeCompare(right.created_at);
  });
  const controlsChanged = Boolean(query) || sortMode !== "newest";

  return (
    <>
      <header className={`page-header ${styles.header}`}>
        <h1>Klien</h1>
        <Link className="button" href="/clients/new">
          Klien Baru
        </Link>
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat klien…</p> : null}
      {data ? <section className="table-shell" aria-busy={loading}>
        {clients.length > 0 ? <LocalListToolbar
          countLabel="klien"
          displayCount={visibleClients.length}
          onQueryChange={setQuery}
          onReset={() => { setQuery(""); setSortMode("newest"); }}
          onSortChange={setSortMode}
          query={query}
          queryLabel="Cari klien"
          queryPlaceholder="Nama, email, atau nomor telepon"
          resetDisabled={!controlsChanged}
          sort={sortMode}
          sortLabel="Urutkan"
          sortOptions={[{ label: "Terbaru", value: "newest" }, { label: "Terlama", value: "oldest" }, { label: "Nama A–Z", value: "name" }]}
          totalCount={clients.length}
        /> : null}
        {clients.length > 0 && visibleClients.length > 0 ? (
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
              {visibleClients.map((client) => (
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
        ) : clients.length > 0 ? (
          <div className="empty-state">
            <h2>Tidak ada klien yang cocok</h2>
            <p className="muted">Coba ubah kata pencarian.</p>
          </div>
        ) : (
          <div className="empty-state">
            <h2>Belum ada klien</h2>
            <p className="muted">
              Mulai dari database klien supaya satu pelanggan bisa punya banyak
              proyek custom dari waktu ke waktu.
            </p>
          </div>
        )}
      </section> : null}
    </>
  );
}
