"use client";

import Image from "next/image";
import { Check, CircleX, Pencil, Store, Upload, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { renameBusinessAction, saveBusinessPhoto } from "./actions";
import styles from "./settings.module.css";

class PhotoInputError extends Error {}

async function preparePhoto(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new PhotoInputError("Gunakan gambar JPG, PNG, atau WebP.");
  }
  if (file.size > 5 * 1024 * 1024) throw new PhotoInputError("Ukuran gambar maksimal 5 MB.");

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Gambar gagal diproses.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Gambar gagal diproses.")), "image/webp", 0.9);
    });
  } finally {
    bitmap.close();
  }
}

function PhotoEditor({ initialPhoto }: { initialPhoto: string | null }) {
  const [photo, setPhoto] = useState(initialPhoto);
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [pending, startUpload] = useTransition();

  function upload(file: File) {
    setMessage("");
    startUpload(async () => {
      try {
        const data = new FormData();
        data.set("photo", await preparePhoto(file), "logo.webp");
        const result = await saveBusinessPhoto(data);
        if (result.photo) setPhoto(result.photo);
        setMessage(result.error ?? "Foto bisnis berhasil diganti.");
      } catch (error) {
        setMessage(error instanceof PhotoInputError
          ? error.message : "Gambar gagal diproses. Coba pilih gambar lain.");
      }
    });
  }

  return (
    <>
      <button type="button" className={styles.avatar} aria-label="Edit foto bisnis" aria-haspopup="dialog"
        onClick={() => { setMessage(""); dialog.current?.showModal(); }}>
        {photo ? <Image key={photo} unoptimized src={photo} alt="" width={54} height={54} /> : <Store aria-hidden size={29} />}
        <span className={styles.pencil}><Pencil aria-hidden size={12} /></span>
      </button>
      <dialog className={styles.photoDialog} ref={dialog} aria-labelledby="photo-title">
        <div className={styles.heading}>
          <h2 id="photo-title">Foto bisnis</h2>
          <button type="button" aria-label="Tutup pratinjau" className={styles.close} onClick={() => dialog.current?.close()}>
            <X aria-hidden size={20} />
          </button>
        </div>
        <div className={styles.preview}>
          {photo ? <Image key={photo} unoptimized src={photo} alt="Foto bisnis saat ini" width={512} height={512} /> : <Store aria-hidden size={84} />}
        </div>
        <p>JPG, PNG, atau WebP hingga 5 MB.</p>
        <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) upload(file);
        }} />
        <button className="button" type="button" disabled={pending} onClick={() => picker.current?.click()}>
          <Upload aria-hidden size={16} /> {pending ? "Menyimpan…" : "Unggah gambar"}
        </button>
        <div role="status">{message}</div>
      </dialog>
    </>
  );
}

type ProfileProps = { name: string; currency: string; photo: string | null; initiallyEditing: boolean };

export function BusinessProfile({ name, currency, photo, initiallyEditing }: ProfileProps) {
  const [editing, setEditing] = useState(initiallyEditing);
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const [pending, startSave] = useTransition();
  const editButton = useRef<HTMLButtonElement>(null);

  function finishEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  return (
    <section className={styles.profile}>
      <PhotoEditor initialPhoto={photo} />
      <div className={styles.heading}>
        <h2>Profil bisnis</h2>
        {!editing && <button type="button" ref={editButton} className={styles.link}
          onClick={() => { setNotice(null); setEditing(true); }}>Edit</button>}
      </div>
      <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setNotice(null);
        startSave(async () => {
          try {
            const error = await renameBusinessAction(data);
            setNotice({ text: error ?? "Nama bisnis berhasil disimpan.", failed: Boolean(error) });
            if (!error) finishEditing();
          } catch {
            setNotice({ text: "Nama bisnis gagal disimpan. Coba lagi.", failed: true });
          }
        });
      }}>
        <dl className={styles.facts}>
          <dt>{editing ? <label htmlFor="businessName">Nama bisnis</label> : "Nama bisnis"}</dt>
          <dd>{editing ? <input className="input" id="businessName" name="businessName" defaultValue={name}
            autoFocus required minLength={2} disabled={pending} /> : name}</dd>
          <dt>Mata uang</dt><dd>{currency}</dd>
          <dt>Akses Anda</dt><dd>Pemilik</dd>
        </dl>
        {editing && <div className={styles.editorActions}>
          <button className={styles.saveName} disabled={pending} type="submit">{pending ? "Menyimpan…" : "Simpan nama"}</button>
          <button className={styles.cancelName} disabled={pending} type="button"
            onClick={() => { setNotice(null); finishEditing(); }}>Batal</button>
        </div>}
      </form>
      {notice && (
        <div className={styles.bannerOverlay}>
          <div className={styles.statusBanner} data-failed={notice.failed} role={notice.failed ? "alert" : "status"}
            onAnimationEnd={event => { if (event.target === event.currentTarget) setNotice(null); }}>
            {notice.failed ? <CircleX aria-hidden size={20} /> : <Check aria-hidden size={20} />}
            <span>{notice.text}</span>
            <span aria-hidden className={styles.bannerProgress} />
          </div>
        </div>
      )}
    </section>
  );
}

