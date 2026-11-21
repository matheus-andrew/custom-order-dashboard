"use client";

import { CashDashboard, type CashDashboardProps } from "@/components/dashboard/cash-dashboard";
import { useBusinessRole, useSessionResource } from "@/components/session-resource-provider";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
  const role = useBusinessRole();
  const router = useRouter();
  const { data, error, sessionChanged, refresh } = useSessionResource<CashDashboardProps>("/api/dashboard", role === "owner");
  useEffect(() => { if (role !== "owner") router.replace("/projects"); }, [role, router]);
  if (role !== "owner") return <p role="status">Mengalihkan ke proyek…</p>;
  return <>
    {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
    {!data && !error ? <p role="status">Memuat dasbor…</p> : null}
    {data ? <CashDashboard {...data} /> : null}
  </>;
}
