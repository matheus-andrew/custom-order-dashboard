import { projectStatusLabels, type ProjectStatus } from "@/domain/project-status";
import { formatRupiah } from "@/lib/format";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

type ProjectRow = {
  clients: { name: string } | null;
  deadline_date: string | null;
  id: string;
  name: string;
  quoted_amount: number;
  status: ProjectStatus;
};

export default async function ProjectsPage() {
  const business = await requireCurrentBusiness();
  const supabase = await createClient();
  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, name, status, quoted_amount, deadline_date, clients(name)")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .returns<ProjectRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Alur quote sampai profit aktual</p>
          <h1>Proyek</h1>
        </div>
        <Link className="button" href="/projects/new">
          Proyek Baru
        </Link>
      </header>

      <section className="table-shell">
        {projects.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Klien</th>
                <th>Status</th>
                <th>Harga Deal</th>
                <th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id}>
                  <td>
                    <Link href={`/projects/${project.id}`}>
                      <strong>{project.name}</strong>
                    </Link>
                  </td>
                  <td>{project.clients?.name ?? "-"}</td>
                  <td>
                    <span className="status status-warning">
                      {projectStatusLabels[project.status]}
                    </span>
                  </td>
                  <td>{formatRupiah(project.quoted_amount)}</td>
                  <td>
                    {project.deadline_date
                      ? new Date(project.deadline_date).toLocaleDateString("id-ID")
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h2>Belum ada proyek</h2>
            <p className="muted">
              Buat proyek pertama setelah klien dibuat. Profit summary akan
              dihitung dari payment dan expense yang melekat ke proyek.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
