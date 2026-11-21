"use client";

import { useState } from "react";
import {
  expenseCategories,
  expenseCategoryLabels,
} from "@/domain/transaction-types";
import { formatRupiah } from "@/lib/format";
import { searchListItems } from "@/lib/local-list";
import { LocalListToolbar } from "@/components/local-list-toolbar";
import Link from "@/components/app-link";
import { useSessionResource } from "@/components/session-resource-provider";
import type { ExpenseSnapshot } from "@/domain/transaction-snapshot";

export default function ExpensesPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<ExpenseSnapshot>("/api/expenses");
  const expenses = data ?? [];
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortMode, setSortMode] = useState("newest");
  const matchingExpenses = searchListItems(expenses, query, (expense) => [
    expense.projects?.name,
    expense.paid_to,
    expenseCategoryLabels[expense.category],
  ]).filter((expense) => categoryFilter === "all" || expense.category === categoryFilter);
  const visibleExpenses = [...matchingExpenses].sort((left, right) => {
    const direction = sortMode === "oldest" ? 1 : -1;
    return direction * left.spent_at.localeCompare(right.spent_at);
  });
  const controlsChanged = Boolean(query) || categoryFilter !== "all" || sortMode !== "newest";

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
        {expenses.length > 0 ? <LocalListToolbar
          countLabel="pengeluaran"
          displayCount={visibleExpenses.length}
          filter={categoryFilter}
          filterLabel="Kategori"
          filterOptions={[{ label: "Semua kategori", value: "all" }, ...expenseCategories.map((category) => ({ label: expenseCategoryLabels[category], value: category }))]}
          onFilterChange={setCategoryFilter}
          onQueryChange={setQuery}
          onReset={() => { setQuery(""); setCategoryFilter("all"); setSortMode("newest"); }}
          onSortChange={setSortMode}
          query={query}
          queryLabel="Cari pengeluaran"
          queryPlaceholder="Proyek, kategori, atau penerima"
          resetDisabled={!controlsChanged}
          sort={sortMode}
          sortLabel="Urutkan tanggal"
          sortOptions={[{ label: "Terbaru", value: "newest" }, { label: "Terlama", value: "oldest" }]}
          totalCount={expenses.length}
        /> : null}
        {expenses.length > 0 && visibleExpenses.length > 0 ? (
          <div className="data-table-scroll" role="region" aria-label="Tabel pengeluaran" tabIndex={0}>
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
                {visibleExpenses.map((expense) => (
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
          </div>
        ) : expenses.length > 0 ? (
          <div className="empty-state">
            <h2>Tidak ada pengeluaran yang cocok</h2>
            <p className="muted">Ubah kata pencarian atau kategori pengeluaran.</p>
          </div>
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
