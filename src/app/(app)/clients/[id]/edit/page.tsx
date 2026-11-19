import { ActionForm } from "@/components/action-form";
import { notFound } from "next/navigation";
import { requireCurrentBusiness } from "@/lib/business-context";
import { createClient } from "@/lib/neon/server";
import { updateClientAction } from "../../actions";

type EditClientPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
};

type ClientEditRow = {
  email: string | null;
  id: string;
  name: string;
  notes: string | null;
  phone: string | null;
};

export default async function EditClientPage({
  params,
  searchParams,
}: EditClientPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const business = await requireCurrentBusiness();
  const ledger = await createClient();

  const { data: client, error } = await ledger
    .from("clients")
    .select("id, name, phone, email, notes")
    .eq("business_id", business.id)
    .eq("id", id)
    .single<ClientEditRow>();

  if (error) {
    throw new Error(error.message);
  }

  if (!client) {
    notFound();
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="page-kicker">Update database pelanggan</p>
          <h1>Edit klien</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={updateClientAction}>
        <input name="clientId" type="hidden" value={client.id} />

        {query.error ? (
          <p className="status status-danger field-full">{query.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="name">Nama klien</label>
          <input
            className="input"
            defaultValue={client.name}
            id="name"
            name="name"
            required
          />
        </div>

        <div className="field">
          <label htmlFor="phone">Nomor HP</label>
          <input
            className="input"
            defaultValue={client.phone ?? ""}
            id="phone"
            name="phone"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="email">Email</label>
          <input
            className="input"
            defaultValue={client.email ?? ""}
            id="email"
            name="email"
            type="email"
          />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea
            className="textarea"
            defaultValue={client.notes ?? ""}
            id="notes"
            name="notes"
          />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Perubahan
          </button>
        </div>
      </ActionForm>
    </>
  );
}
