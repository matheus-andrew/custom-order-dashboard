import { ActionForm } from "@/components/action-form";
import { createClientAction } from "../actions";

type NewClientPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function NewClientPage({
  searchParams,
}: NewClientPageProps) {
  const params = await searchParams;

  return (
    <>
      <header className="page-header">
        <div>
          <p className="muted">Database pelanggan</p>
          <h1>Klien baru</h1>
        </div>
      </header>

      <ActionForm className="card form-grid" action={createClientAction}>
        {params.error ? (
          <p className="status status-danger field-full">{params.error}</p>
        ) : null}

        <div className="field">
          <label htmlFor="name">Nama klien</label>
          <input className="input" id="name" name="name" required />
        </div>

        <div className="field">
          <label htmlFor="phone">Nomor HP</label>
          <input className="input" id="phone" name="phone" />
        </div>

        <div className="field field-full">
          <label htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" />
        </div>

        <div className="field field-full">
          <label htmlFor="notes">Catatan</label>
          <textarea className="textarea" id="notes" name="notes" />
        </div>

        <div className="form-actions field-full">
          <button className="button" type="submit">
            Simpan Klien
          </button>
        </div>
      </ActionForm>
    </>
  );
}
