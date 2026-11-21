"use client";

import {
  expenseCategoryLabels,
} from "@/domain/transaction-types";
import { formatRupiah } from "@/lib/format";
import Link from "@/components/app-link";
import { useSessionResource } from "@/components/session-resource-provider";
import type { ExpenseSnapshot } from "@/domain/transaction-snapshot";

export default function ExpensesPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<ExpenseSnapshot>("/api/expenses");
  const expenses = data ?? [];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Bahan, worker, vendor, transport, revisi</p>
          <h1>Pengeluaran</h1>
        </div>
        <Link className="button" href="/expenses/new">
          Catat Pengeluaran
        </Link>
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat pengeluaran…</p> : null}
      {data ? <section className="table-shell" aria-busy={loading}>
        {expenses.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Kategori</th>
                <th>Nominal</th>
                <th>Dibayar ke</th>
                <th>Tanggal</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td>{expense.projects?.name ?? "-"}</td>
                  <td>{expenseCategoryLabels[expense.category]}</td>
                  <td>{formatRupiah(expense.amount)}</td>
                  <td>{expense.paid_to || "-"}</td>
                  <td>
                    {new Date(expense.spent_at).toLocaleDateString("id-ID")}
                    <p>
                      <Link className="muted" href={`/expenses/${expense.id}/edit`}>
                        Edit
                      </Link>
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h2>Belum ada pengeluaran</h2>
            <p className="muted">
              Catat bahan, worker, vendor, transport, packaging, dan revisi per
              proyek.
            </p>
          </div>
        )}
      </section> : null}
    </>
  );
}
