import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";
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
    staffError?: string;
    staffSuccess?: string;
  }>;
};

export default async function SettingsPage({
  searchParams,
}: SettingsPageProps) {
  const params = await searchParams;
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const supabase = await createClient();
  const [
    { data: subscription, error: subscriptionError },
    { data: members, error: membersError },
  ] = await Promise.all([
    supabase
      .from("subscriptions")
      .select(
        "status, plans(slug, name, active_project_limit, business_limit, staff_limit)",
      )
      .eq("business_id", business.id)
      .maybeSingle<SubscriptionRow>(),
    supabase
      .rpc("list_business_members", {
        target_business_id: business.id,
      }),
  ]);

  const firstError = subscriptionError ?? membersError;
  if (firstError) {
    throw new Error(firstError.message);
  }
  const memberRows = (members ?? []) as BusinessMemberRow[];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">{business.name} - owner-only</p>
          <h1>Pengaturan</h1>
        </div>
      </header>

      <section className="content-grid">
        <article className="card">
          <h2>Bisnis dan subscription</h2>
          <p className="muted">
            Payment gateway belum diintegrasikan. Status subscription saat ini
            dibaca dari tabel Supabase.
          </p>
          <div className="list">
            <div className="row">
              <span>Bisnis</span>
              <strong>{business.name}</strong>
            </div>
            <div className="row">
              <span>Plan</span>
              <strong>{subscription?.plans?.name ?? "Free"}</strong>
            </div>
            <div className="row">
              <span>Status</span>
              <strong>{subscription?.status ?? "active"}</strong>
            </div>
            <div className="row">
              <span>Limit proyek aktif</span>
              <strong>
                {subscription?.plans?.active_project_limit ?? "Unlimited"}
              </strong>
            </div>
          </div>
        </article>

        <article className="card">
          <h2>Tambah staff</h2>
          <p className="muted">
            Staff harus sudah sign up. Setelah ditambahkan, staff bisa membantu
            input klien, proyek, pembayaran, dan pengeluaran.
          </p>

          {params.staffError ? (
            <p className="status status-danger">{params.staffError}</p>
          ) : null}
          {params.staffSuccess ? (
            <p className="status status-success">{params.staffSuccess}</p>
          ) : null}

          <form action={addStaffMemberAction} className="form-stack">
            <div className="field">
              <label htmlFor="email">Email staff</label>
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
                Tambah Staff
              </button>
            </div>
          </form>
        </article>
      </section>

      <section className="card">
        <h2>Anggota bisnis</h2>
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
                  {member.role === "owner" ? "Owner" : "Staff"}
                </span>
                {member.role === "staff" ? (
                  <form action={removeStaffMemberAction}>
                    <input
                      name="memberId"
                      type="hidden"
                      value={member.member_id}
                    />
                    <button className="button-secondary compact-button" type="submit">
                      Hapus
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
