"use client";

import Link from "@/components/app-link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CircleDollarSign,
  Landmark,
  Plus,
  ReceiptText,
  Scale,
  Sparkles,
  WalletCards,
} from "lucide-react";
import { useState } from "react";

type Tone = "blue" | "green" | "red" | "violet" | "yellow";

type MetricCard = {
  detail: string;
  label: string;
  tone: Tone;
  value: string;
};

type SeriesPoint = {
  inflow: number;
  label: string;
  outflow: number;
};

type AttentionItem = {
  detail: string;
  href?: string;
  label: string;
  tone: Tone;
  value: string;
};

export type CashDashboardProps = {
  activeProjectCount: number;
  attentionItems: AttentionItem[];
  cashPositionActive: string;
  completedProfit: string;
  estimatedNetPosition: string;
  expensesThisMonth: string;
  metrics: MetricCard[];
  monthlySeries: SeriesPoint[];
  receivedThisMonth: string;
  taxBasis: string;
  totalReceivables: string;
};

const tabs = ["Kas & Bank", "Kas Kecil", "Cashflow", "Pajak"] as const;

function DashboardMetricCard({ metric }: { metric: MetricCard }) {
  const Icon =
    metric.tone === "green"
      ? ArrowUpRight
      : metric.tone === "red"
        ? ArrowDownRight
        : metric.tone === "yellow"
          ? AlertTriangle
          : metric.tone === "blue"
            ? WalletCards
            : CircleDollarSign;

  return (
    <article className={`dashboard-metric metric-${metric.tone}`}>
      <div className="dashboard-metric-header">
        <span className="dashboard-metric-icon">
          <Icon aria-hidden size={18} />
        </span>
        <span>{metric.label}</span>
      </div>
      <strong>{metric.value}</strong>
      <p>{metric.detail}</p>
    </article>
  );
}

function CashflowChart({ series }: { series: SeriesPoint[] }) {
  const maxValue = Math.max(
    1,
    ...series.flatMap((point) => [point.inflow, point.outflow]),
  );
  const chartWidth = 720;
  const chartHeight = 260;
  const usableWidth = chartWidth - 72;
  const usableHeight = chartHeight - 50;

  function pointPath(key: "inflow" | "outflow") {
    return series
      .map((point, index) => {
        const x =
          48 + (series.length === 1 ? usableWidth : (index / (series.length - 1)) * usableWidth);
        const y = 18 + usableHeight - (point[key] / maxValue) * usableHeight;
        return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <div className="cashflow-chart" aria-label="Grafik arus kas enam bulan">
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img">
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = 18 + usableHeight - tick * usableHeight;
          return (
            <g key={tick}>
              <line x1="48" x2="696" y1={y} y2={y} />
              <text x="12" y={y + 4}>
                {tick === 0 ? "Rp 0" : `${Math.round((maxValue * tick) / 1000000)}jt`}
              </text>
            </g>
          );
        })}
        <path className="chart-line chart-line-green" d={pointPath("inflow")} />
        <path className="chart-line chart-line-red" d={pointPath("outflow")} />
        {series.map((point, index) => {
          const x =
            48 + (series.length === 1 ? usableWidth : (index / (series.length - 1)) * usableWidth);
          return (
            <text className="chart-month" key={point.label} x={x} y="248">
              {point.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

function CompositionRing({
  expensesThisMonth,
  receivedThisMonth,
  totalReceivables,
}: {
  expensesThisMonth: string;
  receivedThisMonth: string;
  totalReceivables: string;
}) {
  return (
    <article className="dashboard-panel composition-panel">
      <div className="panel-heading">
        <div>
          <h2>Komposisi Arus Kas</h2>
          <p>Ringkasan dari data project berjalan.</p>
        </div>
      </div>
      <div className="composition-ring" aria-hidden>
        <span />
        <strong>Summary</strong>
      </div>
      <div className="composition-list">
        <div>
          <span className="legend-dot legend-green" />
          <p>Pemasukan bulan ini</p>
          <strong>{receivedThisMonth}</strong>
        </div>
        <div>
          <span className="legend-dot legend-blue" />
          <p>Piutang aktif</p>
          <strong>{totalReceivables}</strong>
        </div>
        <div>
          <span className="legend-dot legend-red" />
          <p>Pengeluaran bulan ini</p>
          <strong>{expensesThisMonth}</strong>
        </div>
      </div>
    </article>
  );
}

function AttentionPanel({ items }: { items: AttentionItem[] }) {
  return (
    <article className="dashboard-panel attention-panel">
      <div className="panel-heading">
        <div>
          <h2>Butuh Perhatian</h2>
          <p>{items.length} item</p>
        </div>
      </div>
      {items.length > 0 ? (
        <div className="attention-list">
          {items.map((item) => {
            const content = (
              <>
                <span className={`attention-icon metric-${item.tone}`}>
                  <AlertTriangle aria-hidden size={17} />
                </span>
                <div>
                  <strong>{item.label}</strong>
                  <p>{item.detail}</p>
                </div>
                <em>{item.value}</em>
              </>
            );

            return item.href ? (
              <Link className="attention-item" href={item.href} key={item.label}>
                {content}
              </Link>
            ) : (
              <div className="attention-item" key={item.label}>
                {content}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="attention-empty">
          <Sparkles aria-hidden size={22} />
          <strong>Semua aman.</strong>
          <p>Tidak ada peringatan mendesak saat ini.</p>
        </div>
      )}
    </article>
  );
}

export function CashDashboard({
  activeProjectCount,
  attentionItems,
  cashPositionActive,
  completedProfit,
  estimatedNetPosition,
  expensesThisMonth,
  metrics,
  monthlySeries,
  receivedThisMonth,
  taxBasis,
  totalReceivables,
}: CashDashboardProps) {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]>("Cashflow");

  return (
    <div className="dashboard-modern">
      <header className="page-header dashboard-hero">
        <div>
          <h1>Kas & Rekening</h1>
          <p className="page-subtitle">
            Pantau likuiditas project, piutang client, dan pengeluaran dari data
            operasional yang sudah tercatat.
          </p>
        </div>
        <Link className="button dashboard-action" href="/projects/new">
          <Plus aria-hidden size={18} />
          Proyek Baru
        </Link>
      </header>

      <section className="dashboard-metric-grid" aria-label="Ringkasan finansial">
        {metrics.map((metric) => (
          <DashboardMetricCard key={metric.label} metric={metric} />
        ))}
      </section>

      <div className="dashboard-tabs" role="tablist" aria-label="Tampilan dashboard kas">
        {tabs.map((tab) => (
          <button
            aria-selected={activeTab === tab}
            className={activeTab === tab ? "dashboard-tab-active" : ""}
            key={tab}
            onClick={() => setActiveTab(tab)}
            role="tab"
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "Kas & Bank" ? (
        <section className="dashboard-grid dashboard-grid-ledger">
          <article className="dashboard-panel ledger-panel">
            <div className="panel-heading">
              <div>
                <h2>Ringkasan Kas Perusahaan</h2>
                <p>Dihitung dari pembayaran, pengeluaran, dan HPP tercatat.</p>
              </div>
              <span className="status status-info">{activeProjectCount} aktif</span>
            </div>
            <div className="ledger-cards">
              <div className="ledger-card ledger-blue">
                <Landmark aria-hidden size={20} />
                <span>Saldo kas project aktif</span>
                <strong>{cashPositionActive}</strong>
                <p>Payments dikurangi biaya/HPP project aktif.</p>
              </div>
              <div className="ledger-card ledger-green">
                <Banknote aria-hidden size={20} />
                <span>Piutang tertunda</span>
                <strong>{totalReceivables}</strong>
                <p>Sisa tagihan dari project yang belum selesai.</p>
              </div>
              <div className="ledger-card ledger-red">
                <ReceiptText aria-hidden size={20} />
                <span>Pengeluaran bulan ini</span>
                <strong>{expensesThisMonth}</strong>
                <p>Expense project dan HPP bahan tercatat bulan ini.</p>
              </div>
              <div className="ledger-card ledger-yellow">
                <Scale aria-hidden size={20} />
                <span>Estimasi laba/rugi</span>
                <strong>{estimatedNetPosition}</strong>
                <p>Saldo kas aktif + piutang aktif.</p>
              </div>
            </div>
          </article>
          <AttentionPanel items={attentionItems} />
        </section>
      ) : null}

      {activeTab === "Kas Kecil" ? (
        <section className="dashboard-grid dashboard-grid-ledger">
          <article className="dashboard-panel ledger-panel">
            <div className="panel-heading">
              <div>
                <h2>Kas Kecil</h2>
                <p>Belum ada rekening kas kecil terpisah di v1.</p>
              </div>
            </div>
            <div className="placeholder-panel cash-placeholder">
              <WalletCards aria-hidden size={26} />
              <strong>Disiapkan sebagai tampilan operasional.</strong>
              <p>
                Saat ini nominal kas kecil masih menjadi bagian dari cash position
                project dan pengeluaran yang sudah tercatat.
              </p>
            </div>
          </article>
          <AttentionPanel items={attentionItems} />
        </section>
      ) : null}

      {activeTab === "Cashflow" ? (
        <section className="dashboard-grid dashboard-grid-chart">
          <article className="dashboard-panel chart-panel-wide">
            <div className="panel-heading">
              <div>
                <h2>Arus Kas Perusahaan</h2>
                <p>Pemasukan vs pengeluaran enam bulan terakhir.</p>
              </div>
              <div className="chart-legend">
                <span><i className="legend-dot legend-green" /> Pemasukan</span>
                <span><i className="legend-dot legend-red" /> Pengeluaran</span>
              </div>
            </div>
            <CashflowChart series={monthlySeries} />
          </article>
          <CompositionRing
            expensesThisMonth={expensesThisMonth}
            receivedThisMonth={receivedThisMonth}
            totalReceivables={totalReceivables}
          />
        </section>
      ) : null}

      {activeTab === "Pajak" ? (
        <section className="dashboard-grid dashboard-grid-ledger">
          <article className="dashboard-panel ledger-panel">
            <div className="panel-heading">
              <div>
                <h2>Pajak</h2>
                <p>Ringkasan awal, belum menjadi modul pajak resmi.</p>
              </div>
            </div>
            <div className="ledger-cards ledger-cards-three">
              <div className="ledger-card ledger-green">
                <ArrowUpRight aria-hidden size={20} />
                <span>Pemasukan bulan ini</span>
                <strong>{receivedThisMonth}</strong>
                <p>Basis kasar dari pembayaran client.</p>
              </div>
              <div className="ledger-card ledger-red">
                <ArrowDownRight aria-hidden size={20} />
                <span>Pengeluaran bulan ini</span>
                <strong>{expensesThisMonth}</strong>
                <p>Belum diklasifikasikan sebagai deductible/non-deductible.</p>
              </div>
              <div className="ledger-card ledger-blue">
                <CalendarClock aria-hidden size={20} />
                <span>Basis pantauan</span>
                <strong>{taxBasis}</strong>
                <p>Pemasukan dikurangi pengeluaran bulan berjalan.</p>
              </div>
            </div>
          </article>
          <article className="dashboard-panel attention-panel">
            <div className="attention-empty">
              <Scale aria-hidden size={22} />
              <strong>Belum ada aturan pajak di app.</strong>
              <p>Gunakan bagian ini sebagai pengingat, bukan laporan pajak final.</p>
            </div>
          </article>
        </section>
      ) : null}

      <section className="dashboard-grid dashboard-grid-bottom">
        <article className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h2>Profit Selesai</h2>
              <p>Project selesai dengan pembayaran dan biaya tercatat.</p>
            </div>
          </div>
          <div className="dashboard-summary-value">{completedProfit}</div>
        </article>
        <article className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h2>Kas Diterima Bulan Ini</h2>
              <p>Deposit, progress, final, adjustment, dikurangi refund.</p>
            </div>
          </div>
          <div className="dashboard-summary-value">{receivedThisMonth}</div>
        </article>
      </section>
    </div>
  );
}
