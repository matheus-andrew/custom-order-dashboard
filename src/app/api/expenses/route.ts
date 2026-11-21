import { getCurrentBusinessAccess } from "@/lib/business-context";
import type { ExpenseSnapshot } from "@/domain/transaction-snapshot";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const access = await getCurrentBusinessAccess();
    if ("redirectTo" in access) return Response.json({ error: "Sesi atau akses bisnis tidak tersedia." }, { status: access.status, headers });
    const { business, ledger } = access;
    const { data: { user } } = await ledger.auth.getUser();
    if (request.headers.get("x-ledger-scope") !== `${user.id}:${business.id}`) return Response.json({ error: "Sesi atau bisnis telah berubah." }, { status: 409, headers });
    const { data, error } = await ledger.from("expenses").select("id, category, amount, paid_to, spent_at, projects(name)")
      .eq("business_id", business.id).order("spent_at", { ascending: false }).returns<ExpenseSnapshot>();
    if (error) throw new Error("Expense snapshot unavailable");
    return Response.json(data ?? [], { headers });
  } catch {
    return Response.json({ error: "Pengeluaran belum dapat dimuat." }, { status: 500, headers });
  }
}
