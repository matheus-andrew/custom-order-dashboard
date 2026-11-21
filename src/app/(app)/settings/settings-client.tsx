"use client";

import { ChevronLeft, ChevronRight, CreditCard, UserPlus, Users, Zap } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import Link from "@/components/app-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { AccountNameForm } from "./account-name-form";
import { DeleteAccount } from "./delete-account";
import { BusinessProfile } from "./business-profile";
import styles from "./settings.module.css";
import { AddStaffForm, RemoveStaffButton } from "./staff-forms";
import { useSessionResource } from "@/components/session-resource-provider";
import type { SettingsSnapshot } from "@/lib/settings/snapshot";

export default function SettingsClient() {
  const params = useSearchParams();
  const { data, loading, error, sessionChanged, refresh } = useSessionResource<SettingsSnapshot>("/api/settings");
  const staffFeedback = params.get("staffError") || params.get("staffSuccess");
  useEffect(() => { if (staffFeedback) void refresh(); }, [staffFeedback, refresh]);
  return <>
    {error ? <div className="status status-warning" role="alert">{data ? "Menampilkan data terakhir. " : ""}{error} <button className="button-secondary" onClick={() => sessionChanged ? window.location.reload() : void refresh()} type="button">{sessionChanged ? "Muat ulang" : "Coba lagi"}</button></div> : null}
    {!data && !error ? <p role="status">Memuat pengaturan…</p> : null}
    {data ? <SettingsView data={data} loading={loading} error={error} /> : null}
  </>;
}

function SettingsView({ data, loading, error }: { data: SettingsSnapshot; loading: boolean; error: string | null }) {
  const params = useSearchParams();
  const { business, subscription, ownedBusinesses, members: memberRows } = data;
  const isOwner = business.role === "owner";
  const editing = params.get("edit") === "nama" || params.get("rename") === "invalid" || params.get("rename") === "failed";
  const plan = subscription?.plans?.name ?? "Free";
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <nav className={styles.nav} aria-label="Navigasi pengaturan">
          <Link href="/calendar" className={styles.back}>
            <span><ChevronLeft aria-hidden size={20} /></span>Kembali
          </Link>
          <ThemeToggle compact />
        </nav>
        <div className={styles.columns}>
          <header className={styles.intro}>
            <div className={styles.wordmark}><Zap aria-hidden size={19} />Project Ledger</div>
            <h1>{isOwner ? "Pusat bisnis" : "Pengaturan akun"}</h1>
            {isOwner && <p>Kelola profil bisnis, paket langganan, dan akses staf di satu tempat.</p>}
          </header>
          <div className={styles.content}>
            {isOwner && <BusinessProfile
              name={business.name}
              currency={business.currency}
              photo={business.photo}
              initialVersion={data.businessVersion ?? ""}
              initiallyEditing={editing}
            />}
            {isOwner && <h2 className={styles.sectionTitle}>Pengaturan</h2>}
            <AccountNameForm name={business.userName ?? ""} />
            {isOwner && <>
              {params.get("staffError") ? (
                <p className="status status-danger">{params.get("staffError")}</p>
              ) : null}
              {params.get("staffSuccess") ? (
                <p className="status status-success">{params.get("staffSuccess")}</p>
              ) : null}

              <details className={styles.item}>
                <summary><CreditCard aria-hidden /><span>Paket langganan</span><small>{plan}</small><ChevronRight aria-hidden /></summary>
                <dl className={styles.facts}>
                  <dt>Status</dt><dd>{!subscription || subscription.status === "active" ? "Aktif" : subscription.status}</dd>
                  <dt>Limit proyek aktif</dt><dd>{subscription?.plans?.active_project_limit ?? "Tanpa batas"}</dd>
                </dl>
              </details>
              <details className={styles.item}>
                <summary><Users aria-hidden /><span>Anggota bisnis</span><small>{memberRows.length} anggota</small><ChevronRight aria-hidden /></summary>
                <div className="list">
                  {memberRows.map((member) => (
                    <div className="row" key={member.member_id}>
                      <div>
                        <strong>{member.display_name || member.email}</strong>
                        <p className="muted">
                          {member.email} - bergabung{" "}
                          {new Date(member.created_at).toLocaleDateString("id-ID")}
                        </p>
                      </div>
                      <div className="button-row">
                        <span
                          className={`status ${
                            member.role === "owner" ? "status-info" : "status-warning"
                          }`}
                        >
                          {member.role === "owner" ? "Pemilik" : "Staf"}
                        </span>
                        {member.role === "staff" ? (
                          <RemoveStaffButton memberId={member.member_id} />
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
              <details className={styles.item} open={Boolean(params.get("staffError") || params.get("staffSuccess"))}>
                <summary><UserPlus aria-hidden /><span>Tambah staf</span><ChevronRight aria-hidden /></summary>
                <div className={styles.panel}>
                  <p className="muted">
                    Gunakan email yang sudah terdaftar di Project Ledger.
                  </p>

                  <AddStaffForm />
                </div>
              </details>
            </>}
            {ownedBusinesses !== null && (
              <DeleteAccount key={JSON.stringify(ownedBusinesses)} businesses={ownedBusinesses} disabled={loading || Boolean(error)} />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
