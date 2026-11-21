import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readReport } from "@/lib/reports/snapshot";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) return Response.json({ error: "Sesi atau akses bisnis tidak tersedia." }, { status: access.status, headers });
    const { business, ledger } = access;
    const { data: { user } } = await ledger.auth.getUser();
    if (request.headers.get("x-ledger-scope") !== `${user.id}:${business.id}`) return Response.json({ error: "Sesi atau bisnis telah berubah." }, { status: 409, headers });
    if (business.role !== "owner") return Response.json({ error: "Laporan hanya tersedia bagi pemilik." }, { status: 403, headers });
    return Response.json(await readReport(business.id, business.name, ledger), { headers });
  } catch {
    return Response.json({ error: "Laporan belum dapat dimuat." }, { status: 500, headers });
  }
}
