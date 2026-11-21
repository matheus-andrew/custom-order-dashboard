"use client";

import {
  paymentTypeLabels,
} from "@/domain/transaction-types";
import { formatRupiah } from "@/lib/format";
import Link from "@/components/app-link";
import { useSessionResource } from "@/components/session-resource-provider";
import type { PaymentSnapshot } from "@/domain/transaction-snapshot";

export default function PaymentsPage() {
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<PaymentSnapshot>("/api/payments");
  const payments = data ?? [];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Deposit, progress, final, adjustment, refund</p>
          <h1>Pembayaran</h1>
        </div>
        <Link className="button" href="/payments/new">
          Catat Pembayaran
        </Link>
      </header>

      {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
      {!data && !error ? <p role="status">Memuat pembayaran…</p> : null}
      {data ? <section className="table-shell" aria-busy={loading}>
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
      </section> : null}
    </>
  );
}
