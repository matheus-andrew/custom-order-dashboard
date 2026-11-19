import { ActionForm } from "@/components/action-form";
import { notFound } from "next/navigation";
import {
  paymentTypeLabels,
  paymentTypes,
  type PaymentType,
} from "@/domain/transaction-types";
import { MoneyInput } from "@/components/money-input";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { updatePaymentAction } from "../../actions";

type EditPaymentPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

type PaymentEditRow = {
  amount: number;
  id: string;
  notes: string | null;
  paid_at: string;
  payment_method: string | null;
  payment_type: PaymentType;
  project_id: string;
};

type ProjectOption = {
  clients: { name: string } | null;
  id: string;
  name: string;
};

export default async function EditPaymentPage({
  params,
  searchParams,
}: EditPaymentPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

  const [{ data: payment, error: paymentError }, { data: projects, error: projectsError }] =
    await Promise.all([
      ledger
        .from("payments")
        .select("id, project_id, payment_type, amount, payment_method, paid_at, notes")
        .eq("business_id", business.id)
        .eq("id", id)
        .single<PaymentEditRow>(),
      ledger
        .from("projects")
        .select("id, name, clients(name)")
        .eq("business_id", business.id)
        .eq("financial_tracking_enabled", true)
        .order("created_at", { ascending: false })
        .returns<ProjectOption[]>(),
    ]);

  const firstError = paymentError ?? projectsError;
  if (firstError) {
    throw new Error(firstError.message);
  }

  if (!payment) {
    notFound();
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Koreksi uang masuk atau refund</p>
          <h1>Edit pembayaran</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={updatePaymentAction}>
        <input name="paymentId" type="hidden" value={payment.id} />

        {query.error ? (
          <p className="status status-danger field-full">{query.error}</p>
        ) : null}

        <div className="field field-full">
          <label htmlFor="projectId">Proyek</label>
          <select
            className="select"
            defaultValue={payment.project_id}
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
          <label htmlFor="paymentType">Tipe pembayaran</label>
          <select
            className="select"
            defaultValue={payment.payment_type}
            id="paymentType"
            name="paymentType"
            required
          >
            {paymentTypes.map((type) => (
              <option key={type} value={type}>
                {paymentTypeLabels[type]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="amount">Nominal</label>
          <MoneyInput
            defaultValue={payment.amount}
            id="amount"
            name="amount"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="paidAt">Tanggal</label>
          <input
            className="input"
            defaultValue={payment.paid_at}
            id="paidAt"
            name="paidAt"
            required
            type="date"
          />
        </div>

        <div className="field">
          <label htmlFor="paymentMethod">Metode</label>
          <input
            className="input"
            defaultValue={payment.payment_method ?? ""}
            id="paymentMethod"
            name="paymentMethod"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea
            className="textarea"
            defaultValue={payment.notes ?? ""}
            id="notes"
            name="notes"
          />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Pembayaran
          </button>
        </div>
      </ActionForm>
    </>
  );
}
