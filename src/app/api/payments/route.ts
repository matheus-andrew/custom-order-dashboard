import { getCurrentBusinessAccess } from "@/lib/business-context";
import type { PaymentSnapshot } from "@/domain/transaction-snapshot";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) return Response.json({ error: "Sesi atau akses bisnis tidak tersedia." }, { status: access.status, headers });
    const { business, ledger } = access;
    const { data: { user } } = await ledger.auth.getUser();
    if (request.headers.get("x-ledger-scope") !== `${user.id}:${business.id}`) return Response.json({ error: "Sesi atau bisnis telah berubah." }, { status: 409, headers });
    const { data, error } = await ledger.from("payments").select("id, payment_type, amount, payment_method, paid_at, projects(name)")
      .eq("business_id", business.id).order("paid_at", { ascending: false }).returns<PaymentSnapshot>();
    if (error) throw new Error("Payment snapshot unavailable");
    return Response.json(data ?? [], { headers });
  } catch {
    return Response.json({ error: "Pembayaran belum dapat dimuat." }, { status: 500, headers });
  }
}
