"use client";

import Link from "@/components/app-link";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CircleDollarSign, Trophy } from "lucide-react";
import { projectStatusLabels } from "@/domain/project-status";
import { formatPercent, formatRupiah } from "@/lib/format";
import { useBusinessRole, useSessionResource } from "@/components/session-resource-provider";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ReportSnapshot } from "@/lib/reports/snapshot";

export default function ReportsPage() {
  const role = useBusinessRole();
  const router = useRouter();
  const { data, error, sessionChanged, refresh } = useSessionResource<ReportSnapshot>("/api/reports", role === "owner");
  useEffect(() => { if (role !== "owner") router.replace("/projects"); }, [role, router]);
  if (role !== "owner") return <p role="status">Mengalihkan ke proyek…</p>;
  return <>
    {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
    {!data && !error ? <p role="status">Memuat laporan…</p> : null}
    {data ? <ReportView {...data} /> : null}
  </>;
}

function ReportView({ businessName, reportMonth, report }: ReportSnapshot) {
  const metrics = [
    {
      color: "red",
      detail: "Sisa invoice dari proyek yang belum selesai atau belum batal.",
      icon: CircleDollarSign,
      label: "Tagihan aktif",
      value: formatRupiah(report.totalActiveBalanceDue),
    },
    {
      color: "green",
      detail: `Deposit, progress, final, adjustment, dikurangi refund di ${reportMonth}.`,
      icon: ArrowUpRight,
      label: "Kas masuk aktif",
      value: formatRupiah(report.cashReceivedThisMonthInActiveProjects),
    },
    {
      color: "blue",
      detail: `Biaya proyek aktif yang keluar di ${reportMonth}.`,
      icon: ArrowDownRight,
      label: "Biaya aktif",
      value: formatRupiah(report.expensesThisMonthInActiveProjects),
    },
    {
      color: "violet",
      detail: "Akumulasi profit dari proyek berstatus selesai.",
      icon: Trophy,
      label: "Profit selesai",
      value: formatRupiah(report.completedProfit),
    },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">{businessName} / owner-only</p>
          <h1>Laporan cashflow</h1>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Laporan finansial owner">
        {metrics.map((metric) => (
          <article
            className={`kpi-card kpi-card-${metric.color}`}
            key={metric.label}
          >
            <span className="kpi-icon">
              <metric.icon aria-hidden size={28} />
            </span>
            <div className="kpi-label">{metric.label}</div>
            <div className="kpi-value report-kpi-value">
              {metric.value.split(".").map((group, index, groups) => (
                <span key={`${metric.label}-${index}`}>
                  {group}
                  {index < groups.length - 1 ? "." : ""}
                  {index < groups.length - 1 ? <wbr /> : null}
                </span>
              ))}
            </div>
            <p className="muted">{metric.detail}</p>
          </article>
        ))}
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Proyek selesai paling profitable</h2>
          {report.mostProfitableCompletedProject ? (
            <div className="finance-stack">
              <Link
                className="finance-tile finance-tile-green"
                href={`/projects/${report.mostProfitableCompletedProject.id}`}
              >
                <p>
                  {report.mostProfitableCompletedProject.clientName ??
                    "Tanpa nama klien"}
                </p>
                <strong>{report.mostProfitableCompletedProject.name}</strong>
              </Link>
              <div className="list">
                <div className="row">
                  <span>Profit aktual jika lunas</span>
                  <strong>
                    {formatRupiah(
                      report.mostProfitableCompletedProject.summary
                        .actualProfitIfFullyPaid,
                    )}
                  </strong>
                </div>
                <div className="row">
                  <span>Margin</span>
                  <strong>
                    {formatPercent(
                      report.mostProfitableCompletedProject.summary.marginPercent,
                    )}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted">
              Belum ada proyek berstatus selesai. Ubah status proyek menjadi
              Selesai setelah semua pekerjaan beres.
            </p>
          )}
        </article>

        <article className="card">
          <h2>Kas di pekerjaan aktif</h2>
          <div className="finance-stack">
            <div className="finance-tile finance-tile-blue">
              <p>Proyek aktif</p>
              <strong>{report.activeProjectCount}</strong>
            </div>
            <div className="finance-tile finance-tile-green">
              <p>Cash position aktif</p>
              <strong>{formatRupiah(report.activeCashPosition)}</strong>
            </div>
            <div className="finance-tile finance-tile-red">
              <p>Masih perlu ditagih</p>
              <strong>{formatRupiah(report.totalActiveBalanceDue)}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid">
        <article className="card">
          <h2>Tagihan perlu dikejar</h2>
          {report.activeProjectsWithBalance.length > 0 ? (
            <div className="list">
              {report.activeProjectsWithBalance.slice(0, 6).map((project) => (
                <Link className="row" href={`/projects/${project.id}`} key={project.id}>
                  <div>
                    <strong>{project.name}</strong>
                    <p className="muted">
                      {project.clientName ?? "Tanpa nama klien"} -{" "}
                      {projectStatusLabels[project.status]}
                    </p>
                  </div>
                  <strong>{formatRupiah(project.summary.balanceDue)}</strong>
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted">
              Tidak ada sisa tagihan dari proyek aktif saat ini.
            </p>
          )}
        </article>

        <article className="card">
          <h2>Risiko rugi</h2>
          {report.overspentProjects.length > 0 ? (
            <div className="list">
              {report.overspentProjects.slice(0, 5).map((project) => (
                <Link className="row" href={`/projects/${project.id}`} key={project.id}>
                  <div>
                    <strong>{project.name}</strong>
                    <p className="muted">
                      {project.clientName ?? "Tanpa nama klien"} - biaya sudah
                      melewati harga deal
                    </p>
                  </div>
                  <span className="status status-danger">
                    {formatRupiah(project.summary.actualProfitIfFullyPaid)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="placeholder-panel">
              <AlertTriangle aria-hidden size={24} />
              <p className="muted">
                Belum ada proyek yang biaya aktualnya melewati harga deal.
              </p>
            </div>
          )}
        </article>
      </section>
    </>
  );
}
