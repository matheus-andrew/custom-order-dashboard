import {
  projectStatusLabels,
  projectStatuses,
  type ProjectStatus,
} from "@/domain/project-status";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
import { createProjectAction } from "../actions";

type ClientOption = {
  id: string;
  name: string;
};

type NewProjectPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function NewProjectPage({
  searchParams,
}: NewProjectPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  const supabase = await createClient();
  const { data: clients, error } = await supabase
    .from("clients")
    .select("id, name")
    .eq("business_id", business.id)
    .order("name", { ascending: true })
    .returns<ClientOption[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Quote, deposit, produksi, delivery</p>
          <h1>Proyek baru</h1>
        </div>
      </header>

      <form className="card form-grid" action={createProjectAction}>
        {params.error ? (
          <p className="status status-danger field-full">{params.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="clientId">Klien</label>
          <select className="select" id="clientId" name="clientId" required>
            <option value="">Pilih klien</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="name">Nama proyek</label>
          <input
            className="input"
            id="name"
            name="name"
            placeholder="Contoh: Wedding dress akad"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="projectType">Tipe proyek</label>
          <input
            className="input"
            id="projectType"
            name="projectType"
            placeholder="Kebaya, dress, suit"
          />
        </div>

        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            className="select"
            defaultValue="inquiry"
            id="status"
            name="status"
            required
          >
            {projectStatuses.map((status) => (
              <option key={status} value={status}>
                {projectStatusLabels[status as ProjectStatus]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="quotedAmount">Harga deal</label>
          <input
            className="input"
            id="quotedAmount"
            min={0}
            name="quotedAmount"
            required
            type="number"
          />
        </div>

        <div className="field">
          <label htmlFor="estimatedCostAmount">Estimasi biaya</label>
          <input
            className="input"
            id="estimatedCostAmount"
            min={0}
            name="estimatedCostAmount"
            required
            type="number"
          />
        </div>

        <div className="field">
          <label htmlFor="deadlineDate">Deadline</label>
          <input
            className="input"
            id="deadlineDate"
            name="deadlineDate"
            type="date"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea className="textarea" id="notes" name="notes" />
        </div>

        <div className="form-actions field-full">
          <button className="button" disabled={clients.length === 0} type="submit">
            Simpan Proyek
          </button>
          {clients.length === 0 ? (
            <p className="muted">
              Buat klien dulu sebelum membuat proyek pertama.
            </p>
          ) : null}
        </div>
      </form>
    </>
  );
}
