"use client";

import Link from "@/components/app-link";
import { useId, useState } from "react";

type ProjectCostingErrorDialogProps = {
  message: string;
};

export function ProjectCostingErrorDialog({
  message,
}: ProjectCostingErrorDialogProps) {
  const [isOpen, setIsOpen] = useState(Boolean(message));
  const titleId = useId();
  const descriptionId = useId();

  function closeDialog() {
    setIsOpen(false);

    const url = new URL(window.location.href);
    url.searchParams.delete("costingError");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="modal-panel alert-dialog-panel"
        role="alertdialog"
      >
        <div className="section-heading">
          <div>
            <p className="page-kicker">Quotation</p>
            <h2 id={titleId}>Aksi belum bisa dilakukan</h2>
          </div>
        </div>

        <div className="alert-dialog-content" id={descriptionId}>
          <p className="status status-danger">{message}</p>
          <p className="muted">
            Periksa stok bahan atau ubah quantity quotation sebelum mencatat HPP.
          </p>
        </div>

        <div className="form-actions alert-dialog-actions">
          <Link className="button-secondary" href="/materials?createSku=1">
            Input SKU Bahan
          </Link>
          <button className="button" onClick={closeDialog} type="button">
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
