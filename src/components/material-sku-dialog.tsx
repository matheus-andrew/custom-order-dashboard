"use client";

import type { ReactNode } from "react";
import { useId, useState } from "react";

type MaterialSkuDialogProps = {
  children: ReactNode;
};

export function MaterialSkuDialog({ children }: MaterialSkuDialogProps) {
  const [isOpen, setIsOpen] = useState(true);
  const titleId = useId();

  function closeDialog() {
    setIsOpen(false);

    const url = new URL(window.location.href);
    url.searchParams.delete("createSku");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="modal-panel material-sku-dialog-panel"
        role="dialog"
      >
        <div className="section-heading">
          <div>
            <p className="page-kicker">Gudang bahan</p>
            <h2 id={titleId}>Input SKU bahan</h2>
          </div>
          <button
            className="button-secondary compact-button"
            onClick={closeDialog}
            type="button"
          >
            Tutup
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
