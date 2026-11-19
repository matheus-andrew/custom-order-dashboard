"use client";

import type { ReactNode } from "react";
import { useId, useState } from "react";

type StockPurchaseDialogProps = {
  children: ReactNode;
};

export function StockPurchaseDialog({ children }: StockPurchaseDialogProps) {
  const [isOpen, setIsOpen] = useState(true);
  const titleId = useId();

  function closeDialog() {
    setIsOpen(false);

    const url = new URL(window.location.href);
    url.searchParams.delete("purchaseStock");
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
        className="modal-panel stock-purchase-dialog-panel"
        role="dialog"
      >
        <div className="section-heading">
          <div>
            <p className="page-kicker">Gudang bahan</p>
            <h2 id={titleId}>Catat pembelian stock</h2>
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
