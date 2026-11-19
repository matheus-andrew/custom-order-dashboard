import { ActionForm } from "@/components/action-form";
import {
  paymentTypeLabels,
  paymentTypes,
  type PaymentType,
} from "@/domain/transaction-types";
import { MoneyInput } from "@/components/money-input";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { createPaymentAction } from "../actions";

type ProjectOption = {
  clients: { name: string } | null;
  id: string;
  name: string;
};

type NewPaymentPageProps = {
  searchParams: Promise<{
    error?: string;
    projectId?: string;
    returnTo?: string;
  }>;
};

export default async function NewPaymentPage({
  searchParams,
}: NewPaymentPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const { data: projects, error } = await ledger
    .from("projects")
    .select("id, name, clients(name)")
    .eq("business_id", business.id)
    .eq("financial_tracking_enabled", true)
    .order("created_at", { ascending: false })
    .returns<ProjectOption[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Uang masuk atau refund</p>
          <h1>Catat pembayaran</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={createPaymentAction}>
        <input name="returnTo" type="hidden" value={params.returnTo ?? ""} />

        {params.error ? (
          <p className="status status-danger field-full">{params.error}</p>
        ) : null}

        <div className="field field-full">
          <label htmlFor="projectId">Proyek</label>
          <select
            className="select"
            defaultValue={params.projectId ?? ""}
            id="projectId"
            name="projectId"
            required
          >
            <option value="">Pilih proyek</option>
            {projects.map((project) => (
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
            defaultValue="deposit"
            id="paymentType"
            name="paymentType"
            required
          >
            {paymentTypes.map((type) => (
              <option key={type} value={type}>
                {paymentTypeLabels[type as PaymentType]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="amount">Nominal</label>
          <MoneyInput
            id="amount"
            name="amount"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="paidAt">Tanggal</label>
          <input
            className="input"
            defaultValue={new Date().toISOString().slice(0, 10)}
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
            id="paymentMethod"
            name="paymentMethod"
            placeholder="Transfer, cash, kartu"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea className="textarea" id="notes" name="notes" />
        </div>

        <div className="form-actions field-full">
          <button className="button" disabled={projects.length === 0} type="submit">
            Simpan Pembayaran
          </button>
        </div>
      </ActionForm>
    </>
  );
}
