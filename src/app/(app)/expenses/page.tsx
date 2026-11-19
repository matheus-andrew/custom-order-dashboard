import {
  expenseCategoryLabels,
  type ExpenseCategory,
} from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import Link from "@/components/app-link";

type ExpenseRow = {
  amount: number;
  category: ExpenseCategory;
  id: string;
  paid_to: string | null;
  projects: { name: string } | null;
  spent_at: string;
};

export default async function ExpensesPage() {
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const { data: expenses, error } = await ledger
    .from("expenses")
    .select("id, category, amount, paid_to, spent_at, projects(name)")
    .eq("business_id", business.id)
    .order("spent_at", { ascending: false })
    .returns<ExpenseRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Bahan, worker, vendor, transport, revisi</p>
          <h1>Pengeluaran</h1>
        </div>
        <a className="button" href="/expenses/new">
          Catat Pengeluaran
        </a>
      </header>

      <section className="table-shell">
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
      </section>
    </>
  );
}
