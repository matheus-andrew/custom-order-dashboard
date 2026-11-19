import { PublicHeader } from "@/components/public-header";
import { ActionForm } from "@/components/action-form";
import { createBusinessAction } from "./actions";

export const dynamic = "force-dynamic";

type OnboardingPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  const params = await searchParams;

  return (
    <main className="auth-page">
      <PublicHeader />
      <ActionForm className="auth-card" action={createBusinessAction}>
        <h1>Nama studio kamu</h1>
        <p>
          Nama ini akan tampil di dasbor dan dapat diubah di Pengaturan.
        </p>

        {params.error ? (
          <p className="status status-danger">{params.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="businessName">Nama bisnis</label>
          <input
            className="input"
            id="businessName"
            name="businessName"
            placeholder="Contoh: Atelier Melati"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="businessType">Tipe bisnis</label>
          <select
            className="select"
            defaultValue="fashion_designer"
            id="businessType"
            name="businessType"
            required
          >
            <option value="fashion_designer">Fashion designer</option>
            <option value="tailor">Tailor</option>
            <option value="atelier">Atelier</option>
            <option value="other_custom_order">Custom order lain</option>
          </select>
        </div>

        <div className="form-actions">
          <button className="button" type="submit">
            Buat Bisnis
          </button>
        </div>
      </ActionForm>
    </main>
  );
}
