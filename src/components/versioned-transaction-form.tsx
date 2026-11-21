"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updatePaymentAction } from "@/app/(app)/payments/actions";
import { updateExpenseAction } from "@/app/(app)/expenses/actions";
import { useRefreshSessionResource } from "@/components/session-resource-provider";
import { expenseCategoryLabels, paymentTypeLabels } from "@/domain/transaction-types";
import type { ExpenseEditSnapshot, PaymentEditSnapshot } from "@/domain/transaction-snapshot";
import { formatRupiah } from "@/lib/format";

type Current = PaymentEditSnapshot | ExpenseEditSnapshot;
export function VersionedTransactionForm({ children, kind, initialVersion, projects }: {
  children: ReactNode; kind: "payments" | "expenses"; initialVersion: string; projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const [version, setVersion] = useState(initialVersion);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ current?: Current } | null>(null);
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || conflict) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setMessage("");
    startTransition(async () => {
      try {
        const result = kind === "payments" ? await updatePaymentAction(data) : await updateExpenseAction(data);
        if (!result.ok) {
          setConflict(result.conflict ? { current: result.current } : null);
          setMessage(result.error ?? "Transaksi belum tersimpan.");
          return;
        }
        void refresh(`/api/${kind}`);
        void refresh("/api/projects");
        router.push(`/${kind}`);
      } catch {
        setMessage("Penyimpanan belum dapat dipastikan. Periksa koneksi dan coba lagi.");
      } finally { submitting.current = false; }
    });
  }

  const current = conflict?.current;
  return <form className="card form-grid" onSubmit={submit}>
    <input name="version" type="hidden" value={version} />
    <div inert={pending} style={{ display: "contents" }}>{children}</div>
    {message ? <p className="status status-warning field-full" role="alert">{message}</p> : null}
    {current ? <div className="field-full">
      <strong>Data terbaru di server</strong>
      <p className="muted">Proyek: {projects.find((project) => project.id === current.project_id)?.name ?? "Proyek tidak tersedia"} · Nominal: {formatRupiah(Number(current.amount))}</p>
      {"payment_type" in current ? <p className="muted">Tipe: {paymentTypeLabels[current.payment_type]} · Tanggal: {current.paid_at} · Metode: {current.payment_method || "—"}</p> : <p className="muted">Kategori: {expenseCategoryLabels[current.category]} · Tanggal: {current.spent_at} · Dibayar ke: {current.paid_to || "—"}</p>}
      <p className="muted">Catatan: {current.notes || "—"}</p>
      <button className="button-secondary" type="button" onClick={() => { setVersion(current.xmin); setConflict(null); setMessage("Data terbaru ditampilkan. Periksa isian Anda sebelum menyimpan kembali."); router.refresh(); }}>Muat data terbaru</button>
    </div> : null}
    <div className="form-actions field-full"><button className="button" disabled={pending || Boolean(conflict)} type="submit">{pending ? "Menyimpan…" : "Simpan Perubahan"}</button></div>
  </form>;
}
