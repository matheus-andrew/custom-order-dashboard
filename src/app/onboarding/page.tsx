import { PublicHeader } from "@/components/public-header";
import { BusinessCreationForm } from "@/components/business-creation-form";
import { getLedgerAccess } from "@/lib/neon/server";
import { redirect } from "next/navigation";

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
  const access = await getLedgerAccess();
  if ("redirectTo" in access) redirect(access.redirectTo);

  const fields = <>
    <h1>Nama studio kamu</h1>
    <p>Nama ini akan tampil di dasbor dan dapat diubah di Pengaturan.</p>

    {params.error ? <p className="status status-danger">{params.error}</p> : null}

    <div className="field">
      <label htmlFor="businessName">Nama bisnis</label>
      <input className="input" id="businessName" name="businessName" placeholder="Contoh: Atelier Melati" required minLength={2} maxLength={80} />
    </div>

    <div className="field">
      <label htmlFor="businessType">Tipe bisnis</label>
      <select className="select" defaultValue="fashion_designer" id="businessType" name="businessType" required>
        <option value="fashion_designer">Fashion designer</option>
        <option value="tailor">Tailor</option>
        <option value="atelier">Atelier</option>
        <option value="other_custom_order">Custom order lain</option>
      </select>
    </div>
  </>;

  return <main className="auth-page"><PublicHeader /><BusinessCreationForm scope={access.profileId}>{fields}</BusinessCreationForm></main>;
}
