"use client";

import { useState } from "react";
import {
  paymentTypes,
  paymentTypeLabels,
} from "@/domain/transaction-types";
import { formatRupiah } from "@/lib/format";
import { searchListItems } from "@/lib/local-list";
import { LocalListToolbar } from "@/components/local-list-toolbar";
import Link from "@/components/app-link";
import { useSessionResource } from "@/components/session-resource-provider";
import type { PaymentSnapshot } from "@/domain/transaction-snapshot";

export default function PaymentsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<PaymentSnapshot>("/api/payments");
  const payments = data ?? [];
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortMode, setSortMode] = useState("newest");
  const matchingPayments = searchListItems(payments, query, (payment) => [
    payment.projects?.name,
    payment.payment_method,
    paymentTypeLabels[payment.payment_type],
  ]).filter((payment) => typeFilter === "all" || payment.payment_type === typeFilter);
  const visiblePayments = [...matchingPayments].sort((left, right) => {
    const direction = sortMode === "oldest" ? 1 : -1;
    return direction * left.paid_at.localeCompare(right.paid_at);
  });
  const controlsChanged = Boolean(query) || typeFilter !== "all" || sortMode !== "newest";

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Deposit, progress, final, adjustment, refund</p>
          <h1>Pembayaran</h1>
        </div>
        <Link className="button" href="/payments/new">
          Catat Pembayaran
        </Link>
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat pembayaran…</p> : null}
      {data ? <section className="table-shell" aria-busy={loading}>
        {payments.length > 0 ? <LocalListToolbar
          countLabel="pembayaran"
          displayCount={visiblePayments.length}
          filter={typeFilter}
          filterLabel="Tipe pembayaran"
          filterOptions={[{ label: "Semua tipe", value: "all" }, ...paymentTypes.map((type) => ({ label: paymentTypeLabels[type], value: type }))]}
          onFilterChange={setTypeFilter}
          onQueryChange={setQuery}
          onReset={() => { setQuery(""); setTypeFilter("all"); setSortMode("newest"); }}
          onSortChange={setSortMode}
          query={query}
          queryLabel="Cari pembayaran"
          queryPlaceholder="Proyek, tipe, atau metode"
          resetDisabled={!controlsChanged}
          sort={sortMode}
          sortLabel="Urutkan tanggal"
          sortOptions={[{ label: "Terbaru", value: "newest" }, { label: "Terlama", value: "oldest" }]}
          totalCount={payments.length}
        /> : null}
        {payments.length > 0 && visiblePayments.length > 0 ? (
          <div className="data-table-scroll" role="region" aria-label="Tabel pembayaran" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Proyek</th>
                  <th>Tipe</th>
                  <th>Nominal</th>
                  <th>Tanggal</th>
                  <th>Metode</th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{payment.projects?.name ?? "-"}</td>
                    <td>{paymentTypeLabels[payment.payment_type]}</td>
                    <td>{formatRupiah(payment.amount)}</td>
                    <td>{new Date(payment.paid_at).toLocaleDateString("id-ID")}</td>
                    <td>
                      {payment.payment_method || "-"}
                      <p>
                        <Link className="muted" href={`/payments/${payment.id}/edit`}>
                          Edit
                        </Link>
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : payments.length > 0 ? (
          <div className="empty-state">
            <h2>Tidak ada pembayaran yang cocok</h2>
            <p className="muted">Ubah kata pencarian atau tipe pembayaran.</p>
          </div>
        ) : (
          <div className="empty-state">
            <h2>Belum ada pembayaran</h2>
            <p className="muted">
              Catat deposit, progress payment, final payment, adjustment, atau
              refund sesuai proyeknya.
            </p>
          </div>
        )}
      </section> : null}
    </>
  );
}
