import { ChevronLeft, ChevronRight, CreditCard, UserPlus, Users, Zap } from "lucide-react";
import Link from "@/components/app-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { AccountNameForm } from "./account-name-form";
import { DeleteAccount } from "./delete-account";
import { BusinessProfile } from "./business-profile";
import styles from "./settings.module.css";
import { ActionForm } from "@/components/action-form";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { listBusinessesForAccountDeletion } from "@/lib/neon/account-deletion";
import {
  addStaffMemberAction,
  removeStaffMemberAction,
} from "./actions";

type SubscriptionRow = {
  plans: {
    active_project_limit: number | null;
    business_limit: number | null;
    name: string;
    slug: string;
    staff_limit: number | null;
  } | null;
  status: string;
};

type BusinessMemberRow = {
  created_at: string;
  display_name: string | null;
  email: string;
  member_id: string;
  role: "owner" | "staff";
  user_id: string;
};

type SettingsPageProps = {
  searchParams: Promise<{
    edit?: string;
    rename?: string;
    staffError?: string;
    staffSuccess?: string;
  }>;
};

export default async function SettingsPage({
  searchParams,
}: SettingsPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  const isOwner = business.role === "owner";
  const [ledger, ownedBusinesses] = await Promise.all([
    isOwner ? createClient() : null,
    listBusinessesForAccountDeletion(),
  ]);
  const [
    { data: subscription, error: subscriptionError },
    { data: members, error: membersError },
  ] = ledger ? await Promise.all([
    ledger
      .from("subscriptions")
      .select(
        "status, plans(slug, name, active_project_limit, business_limit, staff_limit)",
      )
      .eq("business_id", business.id)
      .maybeSingle<SubscriptionRow>(),
    ledger
      .rpc("list_business_members", {
        target_business_id: business.id,
      }),
  ]) : [{ data: null, error: null }, { data: null, error: null }];

  const firstError = subscriptionError ?? membersError;
  if (firstError) {
    throw new Error(firstError.message);
  }
  const memberRows = (members ?? []) as BusinessMemberRow[];

  const editing = params.edit === "nama" || params.rename === "invalid" || params.rename === "failed";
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
              initiallyEditing={editing}
            />}
            {isOwner && <h2 className={styles.sectionTitle}>Pengaturan</h2>}
            <AccountNameForm name={business.userName ?? ""} />
            {isOwner && <>
              {params.staffError ? (
                <p className="status status-danger">{params.staffError}</p>
              ) : null}
              {params.staffSuccess ? (
                <p className="status status-success">{params.staffSuccess}</p>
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
                          <ActionForm action={removeStaffMemberAction}>
                            <input
                              name="memberId"
                              type="hidden"
                              value={member.member_id}
                            />
                            <button className="button-secondary compact-button" type="submit">
                              Hapus
                            </button>
                          </ActionForm>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
              <details className={styles.item} open={Boolean(params.staffError || params.staffSuccess)}>
                <summary><UserPlus aria-hidden /><span>Tambah staf</span><ChevronRight aria-hidden /></summary>
                <div className={styles.panel}>
                  <p className="muted">
                    Gunakan email yang sudah terdaftar di Project Ledger.
                  </p>

                  <ActionForm action={addStaffMemberAction} className="form-stack">
                    <div className="field">
                      <label htmlFor="email">Email staf</label>
                      <input
                        className="input"
                        id="email"
                        name="email"
                        placeholder="staff@email.com"
                        required
                        type="email"
                      />
                    </div>
                    <div className="form-actions">
                      <button className="button" type="submit">
                        Tambah staf
                      </button>
                    </div>
                  </ActionForm>
                </div>
              </details>
            </>}
            {ownedBusinesses !== null && (
              <DeleteAccount key={JSON.stringify(ownedBusinesses)} businesses={ownedBusinesses} />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
