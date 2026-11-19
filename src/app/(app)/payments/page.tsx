import {
  paymentTypeLabels,
  type PaymentType,
} from "@/domain/transaction-types";
import { requireCurrentBusiness } from "@/lib/business-context";
import { formatRupiah } from "@/lib/format";
import { createClient } from "@/lib/neon/server";
import Link from "@/components/app-link";

type PaymentRow = {
  amount: number;
  id: string;
  paid_at: string;
  payment_method: string | null;
  payment_type: PaymentType;
  projects: { name: string } | null;
};

export default async function PaymentsPage() {
  const business = await requireCurrentBusiness();
  const ledger = await createClient();
  const { data: payments, error } = await ledger
    .from("payments")
    .select("id, payment_type, amount, payment_method, paid_at, projects(name)")
    .eq("business_id", business.id)
    .order("paid_at", { ascending: false })
    .returns<PaymentRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Deposit, progress, final, adjustment, refund</p>
          <h1>Pembayaran</h1>
        </div>
        <a className="button" href="/payments/new">
          Catat Pembayaran
        </a>
      </header>

      <section className="table-shell">
        {payments.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Proyek</th>
                <th>Tipe</th>
                <th>Nominal</th>
                <th>Tanggal</th>
                <th>Metode</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.projects?.name ?? "-"}</td>
                  <td>{paymentTypeLabels[payment.payment_type]}</td>
                  <td>{formatRupiah(payment.amount)}</td>
                  <td>{new Date(payment.paid_at).toLocaleDateString("id-ID")}</td>
                  <td>
                    {payment.payment_method || "-"}
                    <p>
                      <Link className="muted" href={`/payments/${payment.id}/edit`}>
                        Edit
                      </Link>
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h2>Belum ada pembayaran</h2>
            <p className="muted">
              Catat deposit, progress payment, final payment, adjustment, atau
              refund sesuai proyeknya.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
