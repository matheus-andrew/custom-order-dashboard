import { getCurrentBusinessAccess } from "@/lib/business-context";
import { readMaterials } from "@/lib/materials/snapshot";
import { stockPurchaseRetryAvailable } from "@/lib/materials/capabilities";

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
    const [snapshot, safeStockPurchaseRetry] = await Promise.all([
      readMaterials(business.id, ledger),
      stockPurchaseRetryAvailable(user.id),
    ]);
    return Response.json({ ...snapshot, role: business.role, safeStockPurchaseRetry }, { headers });
  } catch {
    return Response.json({ error: "Bahan belum dapat dimuat." }, { status: 500, headers });
  }
}
