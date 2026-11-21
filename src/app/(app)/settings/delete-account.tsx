"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import type { OwnedBusiness } from "@/lib/neon/account-deletion";
import { broadcastSessionChange } from "@/lib/session-broadcast";
import { deleteAccountAction } from "./actions";
import styles from "./settings.module.css";

export function DeleteAccount({ businesses, disabled = false }: { businesses: OwnedBusiness[]; disabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [confirmation, setConfirmation] = useState("");
  const [error, submit, pending] = useActionState(deleteAccountAction.bind(null, businesses), null);
  const ownsBusinesses = businesses.length > 0;
  const title = ownsBusinesses ? "Hapus akun dan bisnis" : "Hapus akun";

  return (
    <section className={styles.deleteAccount} aria-label="Penghapusan akun">
      <button className={styles.deleteAccountTrigger} type="button" disabled={disabled} onClick={() => {
        setConfirmation("");
        if (password.current) password.current.value = "";
        dialog.current?.showModal();
      }}>
        <Trash2 size={18} aria-hidden /> Hapus akun
      </button>
      <dialog
        ref={dialog}
        className={styles.photoDialog}
        aria-labelledby="delete-account-title"
        onCancel={event => { if (pending) event.preventDefault(); }}
      >
        <h2 id="delete-account-title">{title}</h2>
        <p>Penghapusan bersifat permanen dan akan mengakhiri akses akun ini.</p>
        {ownsBusinesses ? (
          <>
            <p>Klien, proyek, kalender, stok, dan catatan keuangan dari bisnis berikut ikut terhapus.</p>
            <ul className={styles.deletionBusinesses}>
              {businesses.map(business => <li key={business.id}>{business.name}</li>)}
            </ul>
          </>
        ) : (
          <p>Akun dan keanggotaan Anda akan dihapus. Data bisnis tempat Anda bekerja tetap tersedia bagi anggota lain.</p>
        )}
        <form action={submit} aria-busy={pending} onSubmitCapture={() => broadcastSessionChange()}>
          <div className="field">
            <label htmlFor="deleteAccountPassword">Kata sandi</label>
            <input className="input" id="deleteAccountPassword" name="password" type="password"
              autoComplete="current-password" ref={password} required disabled={pending} />
          </div>
          {ownsBusinesses && (
            <div className="field">
              <label htmlFor="deleteAccountConfirmation">Ketik HAPUS BISNIS</label>
              <input className="input" id="deleteAccountConfirmation" name="confirmation" autoComplete="off"
                value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={pending} />
            </div>
          )}
          {error && <p className="status status-danger" role="alert">{error}</p>}
          <div className={styles.editorActions}>
            <button className={styles.deleteAccountSubmit} type="submit"
              disabled={pending || (ownsBusinesses && confirmation.trim() !== "HAPUS BISNIS")}>
              {pending ? "Menghapus…" : "Hapus permanen"}
            </button>
            <button className={styles.cancelName} type="button" disabled={pending}
              onClick={() => dialog.current?.close()}>Batal</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
