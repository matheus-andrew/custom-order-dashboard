import { getCurrentBusinessAccess } from "@/lib/business-context";
import type { DecisionSnapshot } from "@/domain/decision-snapshot";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) return Response.json({ error: "Sesi atau akses bisnis tidak tersedia." }, { status: access.status, headers });
    const { business, ledger } = access;
    const { data: { user } } = await ledger.auth.getUser();
    if (request.headers.get("x-ledger-scope") !== `${user.id}:${business.id}`) {
      return Response.json({ error: "Sesi atau bisnis telah berubah." }, { status: 409, headers });
    }
    const [projects, decisions] = await Promise.all([
      ledger.from("projects").select("id, name").eq("business_id", business.id).order("name", { ascending: true }).returns<DecisionSnapshot["projects"]>(),
      ledger.from("project_decisions").select("id, project_id, title, status, assigned_to, reviewer_region, target_date, notes, updated_at, projects(name)")
        .eq("business_id", business.id).order("target_date", { ascending: true }).returns<DecisionSnapshot["decisions"]>(),
    ]);
    if (projects.error || decisions.error) throw new Error("Decision snapshot unavailable");
    return Response.json({ projects: projects.data ?? [], decisions: decisions.data ?? [] } satisfies DecisionSnapshot, { headers });
  } catch {
    return Response.json({ error: "Keputusan belum dapat dimuat." }, { status: 500, headers });
  }
}
