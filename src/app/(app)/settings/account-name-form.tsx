"use client";

import { ChevronRight, UserRound } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useRefreshSessionResource } from "@/components/session-resource-provider";
import { updateAccountNameAction } from "./actions";
import styles from "./settings.module.css";

export function AccountNameForm({ name }: { name: string }) {
  const [result, saveName, pending] = useActionState(updateAccountNameAction, null);
  const refresh = useRefreshSessionResource();
  const router = useRouter();
  const lastSaved = useRef<string | null>(null);
  useEffect(() => {
    if (result?.name && lastSaved.current !== result.name) {
      lastSaved.current = result.name;
      void refresh("/api/settings");
      router.refresh();
    }
  }, [result, refresh, router]);
  const savedName = result?.name ?? name;

  return (
    <details className={styles.item}>
      <summary>
        <UserRound aria-hidden />
        <span>Nama pengguna</span>
        <small className={styles.accountSummary} title={savedName}>{savedName || "Belum diatur"}</small>
        <ChevronRight aria-hidden />
      </summary>
      <form action={saveName} className={styles.panel}>
        <div className="field">
          <label htmlFor="accountName">Nama tampilan</label>
          <input className="input" id="accountName" name="name" autoComplete="name"
            defaultValue={savedName} minLength={2} maxLength={80} required disabled={pending} />
        </div>
        <div className={styles.editorActions}>
          <button className={styles.saveName} type="submit" disabled={pending}>
            {pending ? "Menyimpan…" : "Simpan nama pengguna"}
          </button>
        </div>
        {result && (result.error
          ? <p className="status status-danger" role="alert">{result.error}</p>
          : <p className="status status-success" role="status">Nama pengguna berhasil disimpan.</p>)}
      </form>
    </details>
  );
}
