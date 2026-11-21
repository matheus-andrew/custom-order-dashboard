import { getCurrentBusinessAccess } from "@/lib/business-context";
import type { ClientListSnapshot } from "@/domain/client-snapshot";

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
    const { data, error } = await ledger.from("clients")
      .select("id, name, phone, email, created_at").eq("business_id", business.id)
      .order("created_at", { ascending: false }).returns<ClientListSnapshot>();
    if (error) throw new Error("Client snapshot unavailable");
    return Response.json(data ?? [], { headers });
  } catch {
    return Response.json({ error: "Klien belum dapat dimuat." }, { status: 500, headers });
  }
}
