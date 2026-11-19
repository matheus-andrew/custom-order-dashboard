import { ActionForm } from "@/components/action-form";
import Link from "@/components/app-link";
import { createDecisionAction, updateDecisionStatusAction } from "@/app/(app)/workspace/actions";
import { atelierDecisionStatusLabels, atelierDecisionStatuses, type AtelierDecisionStatus } from "@/domain/atelier-production";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";

type ProjectOption = { id: string; name: string };
type DecisionRow = {
  assigned_to: string | null;
  id: string;
  notes: string | null;
  project_id: string;
  projects: { name: string } | null;
  reviewer_region: string | null;
  status: AtelierDecisionStatus;
  target_date: string | null;
  title: string;
};

export default async function DecisionsPage() {
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const [projectResult, decisionResult] = await Promise.all([
    ledger.from("projects").select("id, name").eq("business_id", business.id).order("name", { ascending: true }).returns<ProjectOption[]>(),
    ledger.from("project_decisions").select("id, project_id, title, status, assigned_to, reviewer_region, target_date, notes, projects(name)")
      .eq("business_id", business.id).order("target_date", { ascending: true }).returns<DecisionRow[]>(),
  ]);
  const error = projectResult.error ?? decisionResult.error;
  if (error) throw new Error(error.message);
  const projects = projectResult.data ?? [];
  const decisions = decisionResult.data ?? [];

  return (
    <>
      <header className="page-header">
        <div><p className="muted">Keputusan desain dan pekerjaan yang perlu ditinjau</p><h1>Keputusan</h1><p className="muted">Catat opsi yang perlu persetujuan agar review tidak hilang di chat.</p></div>
        <span className="status status-warning">{decisions.filter((decision) => decision.status === "needs_checking" || decision.status === "tentative").length} menunggu</span>
      </header>

      <section className="content-grid">
        <article className="card">
          <div className="section-heading"><div><p className="muted">Tambahkan konteks</p><h2>Keputusan baru</h2></div></div>
          {projects.length ? (
            <ActionForm action={createDecisionAction} className="form-grid">
              <label className="field field-full"><span>Proyek</span><select className="input" name="projectId" required>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
              <label className="field field-full"><span>Yang perlu diputuskan</span><input className="input" name="title" placeholder="Contoh: pilih arah draping bodice" required /></label>
              <label className="field"><span>Penanggung jawab review</span><input className="input" name="assignedTo" placeholder="Nama atau peran" /></label>
              <label className="field"><span>Lokasi / zona reviewer</span><input className="input" name="reviewerRegion" placeholder="Jepang" /></label>
              <label className="field"><span>Target review</span><input className="input" name="targetDate" type="date" /></label>
              <label className="field"><span>Status awal</span><select className="input" defaultValue="needs_checking" name="status">{atelierDecisionStatuses.map((status) => <option key={status} value={status}>{atelierDecisionStatusLabels[status]}</option>)}</select></label>
              <label className="field field-full"><span>Catatan / opsi</span><textarea className="input" name="notes" rows={3} /></label>
              <button className="button field-full" type="submit">Simpan keputusan</button>
            </ActionForm>
          ) : <p className="muted">Buat proyek terlebih dahulu.</p>}
        </article>

        <article className="card">
          <div className="section-heading"><div><p className="muted">Review aktif</p><h2>Antrean keputusan</h2></div><span className="status status-info">{decisions.length} item</span></div>
          {decisions.length ? (
            <div className="list">
              {decisions.map((decision) => (
                <div className="decision-card" key={decision.id}>
                  <div className="section-heading"><div><h3>{decision.title}</h3><p className="muted">{decision.projects?.name ?? "Proyek"}{decision.assigned_to ? ` · ${decision.assigned_to}` : ""}{decision.reviewer_region ? ` · ${decision.reviewer_region}` : ""}</p></div><span className={`status ${decision.status === "approved" ? "status-success" : decision.status === "changes_requested" ? "status-danger" : "status-warning"}`}>{atelierDecisionStatusLabels[decision.status]}</span></div>
                  {decision.target_date ? <p className="muted">Target {new Date(`${decision.target_date}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</p> : null}
                  {decision.notes ? <p>{decision.notes}</p> : null}
                  <div className="decision-actions">
                    <Link className="button-secondary" href={`/projects/${decision.project_id}`}>Buka proyek</Link>
                    <ActionForm action={updateDecisionStatusAction} className="inline-form">
                      <input name="decisionId" type="hidden" value={decision.id} />
                      <input name="projectId" type="hidden" value={decision.project_id} />
                      <select aria-label="Status keputusan" className="input" defaultValue={decision.status} name="status">{atelierDecisionStatuses.map((status) => <option key={status} value={status}>{atelierDecisionStatusLabels[status]}</option>)}</select>
                      <button className="button-secondary" type="submit">Perbarui</button>
                    </ActionForm>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty-state"><h3>Belum ada keputusan yang tercatat</h3><p className="muted">Tambahkan review yang butuh persetujuan atau pilih status tentative untuk opsi yang masih menunggu.</p></div>}
        </article>
      </section>
    </>
  );
}
