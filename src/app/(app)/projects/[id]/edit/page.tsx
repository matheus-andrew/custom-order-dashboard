import { notFound } from "next/navigation";
import {
  projectStatusLabels,
  projectStatuses,
  type ProjectStatus,
} from "@/domain/project-status";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
import { updateProjectAction } from "../../actions";

type EditProjectPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

type ProjectEditRow = {
  deadline_date: string | null;
  estimated_cost_amount: number;
  id: string;
  name: string;
  notes: string | null;
  project_type: string | null;
  quoted_amount: number;
  status: ProjectStatus;
};

export default async function EditProjectPage({
  params,
  searchParams,
}: EditProjectPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const supabase = await createClient();

  const { data: project, error } = await supabase
    .from("projects")
    .select(
      "id, name, project_type, status, quoted_amount, estimated_cost_amount, deadline_date, notes",
    )
    .eq("business_id", business.id)
    .eq("id", id)
    .single<ProjectEditRow>();

  if (error) {
    throw new Error(error.message);
  }

  if (!project) {
    notFound();
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Update status dan angka proyek</p>
          <h1>Edit proyek</h1>
        </div>
      </header>

      <form className="card form-grid" action={updateProjectAction}>
        <input name="projectId" type="hidden" value={project.id} />

        {query.error ? (
          <p className="status status-danger field-full">{query.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="name">Nama proyek</label>
          <input
            className="input"
            defaultValue={project.name}
            id="name"
            name="name"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="projectType">Tipe proyek</label>
          <input
            className="input"
            defaultValue={project.project_type ?? ""}
            id="projectType"
            name="projectType"
          />
        </div>

        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            className="select"
            defaultValue={project.status}
            id="status"
            name="status"
            required
          >
            {projectStatuses.map((status) => (
              <option key={status} value={status}>
                {projectStatusLabels[status]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="deadlineDate">Deadline</label>
          <input
            className="input"
            defaultValue={project.deadline_date ?? ""}
            id="deadlineDate"
            name="deadlineDate"
            type="date"
          />
        </div>

        <div className="field">
          <label htmlFor="quotedAmount">Harga deal</label>
          <input
            className="input"
            defaultValue={project.quoted_amount}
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
            defaultValue={project.estimated_cost_amount}
            id="estimatedCostAmount"
            min={0}
            name="estimatedCostAmount"
            required
            type="number"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea
            className="textarea"
            defaultValue={project.notes ?? ""}
            id="notes"
            name="notes"
          />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Perubahan
          </button>
        </div>
      </form>
    </>
  );
}
