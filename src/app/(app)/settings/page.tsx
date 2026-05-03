import { requireCurrentBusiness, requireOwner } from "@/lib/business-context";
import { createClient } from "@/lib/supabase/server";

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

export default async function SettingsPage() {
  const business = await requireCurrentBusiness();
  requireOwner(business);

  const supabase = await createClient();
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select(
      "status, plans(slug, name, active_project_limit, business_limit, staff_limit)",
    )
    .eq("business_id", business.id)
    .maybeSingle<SubscriptionRow>();

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">{business.name} - owner-only</p>
          <h1>Pengaturan</h1>
        </div>
      </header>

      <section className="card">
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
      </section>
    </>
  );
}
