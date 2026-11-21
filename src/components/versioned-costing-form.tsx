"use client";

import { useLayoutEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updateProjectCostingAction } from "@/app/(app)/costing/actions";
import { useRefreshSessionResource, useSessionDraft } from "@/components/session-resource-provider";

type CurrentCosting = {
  updated_at: string;
  manual_rent_price: number | null;
  manual_sell_price: number | null;
  notes: string | null;
  rent_multiplier: number;
  sell_multiplier: number;
  target_margin_percent: number;
};

type CostingDraftData = { current?: CurrentCosting };

function formatMoney(value: number | null) {
  return value === null ? "" : `Rp ${Number(value).toLocaleString("id-ID")}`;
}

function setField(form: HTMLFormElement, name: string, value: string) {
  const control = form.elements.namedItem(name);
  if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
    control.value = value;
  }
}

export function VersionedCostingForm({ children, costingId, projectId, updatedAt }: {
  children: ReactNode;
  costingId: string;
  projectId: string;
  updatedAt: string;
}) {
  const router = useRouter();
  const refresh = useRefreshSessionResource();
  const { draft, setDraft, clearDraft } = useSessionDraft<CostingDraftData>(`project-costing:${costingId}`);
  const formRef = useRef<HTMLFormElement>(null);
  const restored = useRef(false);
  const submitting = useRef(false);
  const [version, setVersion] = useState(draft?.fields.updatedAt ?? updatedAt);
  const [pending, startTransition] = useTransition();

  useLayoutEffect(() => {
    if (restored.current || !draft || !formRef.current) return;
    restored.current = true;
    setVersion(draft.fields.updatedAt || updatedAt);
    for (const [name, value] of Object.entries(draft.fields)) {
      if (name === "projectId" || name === "costingId" || name === "updatedAt") continue;
      setField(formRef.current, name, value);
    }
  }, [draft, updatedAt]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || draft?.pending || draft?.completed || draft?.data?.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("updatedAt", version);
    const requestId = draft?.requestId ?? crypto.randomUUID();
    const fields = Object.fromEntries([...data].map(([name, value]) => [name, String(value)]));
    setDraft({ requestId, fields, pending: true, error: null });

    startTransition(async () => {
      try {
        const result = await updateProjectCostingAction(data);
        if (!result.ok) {
          setDraft({ requestId, fields, pending: false, error: result.error, data: result.current ? { current: result.current } : undefined });
          return;
        }
        void refresh("/api/projects");
        void refresh("/api/dashboard");
        void refresh("/api/reports");
        if (form.isConnected) {
          clearDraft();
          form.reset();
          router.refresh();
        } else {
          setDraft({ requestId, fields, pending: false, error: null, completed: true });
        }
      } catch {
        setDraft({ requestId, fields, pending: false, error: "Status penyimpanan belum dapat dipastikan. Coba ulang dengan isian yang sama.", uncertain: true });
      } finally {
        submitting.current = false;
      }
    });
  }

  function loadCurrent() {
    const current = draft?.data?.current;
    const form = formRef.current;
    if (!current || !form) return;
    setField(form, "rentMultiplier", String(current.rent_multiplier));
    setField(form, "sellMultiplier", String(current.sell_multiplier));
    setField(form, "targetMarginPercent", String(current.target_margin_percent));
    setField(form, "manualRentPrice", formatMoney(current.manual_rent_price));
    setField(form, "manualSellPrice", formatMoney(current.manual_sell_price));
    setField(form, "notes", current.notes ?? "");
    setVersion(current.updated_at);
    setDraft({ ...draft, fields: { ...draft.fields, updatedAt: current.updated_at }, pending: false, error: "Versi terbaru dimuat. Periksa perubahan Anda sebelum menyimpan kembali.", data: undefined });
  }

  const locked = pending || Boolean(draft?.pending) || Boolean(draft?.data?.current) || Boolean(draft?.completed);
  return <form ref={formRef} className="form-stack" onSubmit={submit} onChange={event => {
    if (locked) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]));
    fields.projectId = projectId;
    fields.costingId = costingId;
    fields.updatedAt = version;
    setDraft({ requestId: draft?.requestId ?? crypto.randomUUID(), fields, pending: false, error: null });
  }}>
    <input name="projectId" type="hidden" value={projectId} readOnly />
    <input name="costingId" type="hidden" value={costingId} readOnly />
    <input name="updatedAt" type="hidden" value={version} readOnly />
    <div inert={locked} style={{ display: "contents" }}>{children}</div>
    {draft?.error ? <p className="muted" role={draft.data?.current || draft.uncertain ? "alert" : "status"}>{draft.error}</p> : null}
    {draft?.data?.current ? <div aria-label="Quotation terbaru di server">
      <strong>Quotation terbaru di server</strong>
      <p className="muted">Rent {formatMoney(draft.data.current.manual_rent_price) || "otomatis"} · Sell {formatMoney(draft.data.current.manual_sell_price) || "otomatis"}</p>
      <p className="muted">Multiplier rent {draft.data.current.rent_multiplier} · sell {draft.data.current.sell_multiplier} · target margin {draft.data.current.target_margin_percent}%</p>
      <p className="muted">Catatan: {draft.data.current.notes || "—"}</p>
      <button className="button-secondary compact-button" onClick={loadCurrent} type="button">Muat versi terbaru, pertahankan isian</button>
    </div> : null}
    {draft?.completed ? <p role="status" className="muted">Quotation tersimpan saat Anda berpindah halaman. Muat ulang proyek sebelum mengedit lagi.</p> : null}
    <div className="form-actions">
      {draft?.uncertain ? <button className="button-secondary compact-button" disabled={pending} type="button" onClick={() => formRef.current?.requestSubmit()}>{pending ? "Menyimpan…" : "Coba simpan ulang"}</button>
        : draft?.completed ? <button className="button-secondary compact-button" type="button" onClick={() => { clearDraft(); router.refresh(); }}>Muat quotation terbaru</button>
          : <button className="button-secondary compact-button" disabled={locked} type="submit">{pending ? "Menyimpan…" : "Simpan Quotation"}</button>}
    </div>
  </form>;
}
