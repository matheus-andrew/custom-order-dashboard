import { ActionForm } from "@/components/action-form";
import { notFound } from "next/navigation";
import {
  expenseCategories,
  expenseCategoryLabels,
  type ExpenseCategory,
} from "@/domain/transaction-types";
import { MoneyInput } from "@/components/money-input";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { updateExpenseAction } from "../../actions";

type EditExpensePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

type ExpenseEditRow = {
  amount: number;
  category: ExpenseCategory;
  id: string;
  notes: string | null;
  paid_to: string | null;
  project_id: string;
  spent_at: string;
};

type ProjectOption = {
  clients: { name: string } | null;
  id: string;
  name: string;
};

export default async function EditExpensePage({
  params,
  searchParams,
}: EditExpensePageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

  const [{ data: expense, error: expenseError }, { data: projects, error: projectsError }] =
    await Promise.all([
      ledger
        .from("expenses")
        .select("id, project_id, category, amount, paid_to, spent_at, notes")
        .eq("business_id", business.id)
        .eq("id", id)
        .single<ExpenseEditRow>(),
      ledger
        .from("projects")
        .select("id, name, clients(name)")
        .eq("business_id", business.id)
        .eq("financial_tracking_enabled", true)
        .order("created_at", { ascending: false })
        .returns<ProjectOption[]>(),
    ]);

  const firstError = expenseError ?? projectsError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  if (!expense) {
    notFound();
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Koreksi biaya produksi</p>
          <h1>Edit pengeluaran</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={updateExpenseAction}>
        <input name="expenseId" type="hidden" value={expense.id} />

        {query.error ? (
          <p className="status status-danger field-full">{query.error}</p>
        ) : null}

        <div className="field field-full">
          <label htmlFor="projectId">Proyek</label>
          <select
            className="select"
            defaultValue={expense.project_id}
            id="projectId"
            name="projectId"
            required
          >
            {(projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name} - {project.clients?.name ?? "Tanpa nama klien"}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="category">Kategori</label>
          <select
            className="select"
            defaultValue={expense.category}
            id="category"
            name="category"
            required
          >
            {expenseCategories.map((category) => (
              <option key={category} value={category}>
                {expenseCategoryLabels[category]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="amount">Nominal</label>
          <MoneyInput
            defaultValue={expense.amount}
            id="amount"
            name="amount"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="paidTo">Dibayar ke</label>
          <input
            className="input"
            defaultValue={expense.paid_to ?? ""}
            id="paidTo"
            name="paidTo"
          />
        </div>

        <div className="field">
          <label htmlFor="spentAt">Tanggal</label>
          <input
            className="input"
            defaultValue={expense.spent_at}
            id="spentAt"
            name="spentAt"
            required
            type="date"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea
            className="textarea"
            defaultValue={expense.notes ?? ""}
            id="notes"
            name="notes"
          />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Pengeluaran
          </button>
        </div>
      </ActionForm>
    </>
  );
}
