"use client";

import { useId, useRef, useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function DocumentPreview({ locale, versionId, fileName }: {
  locale: Locale;
  versionId: string;
  fileName: string;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const url = `/files/${encodeURIComponent(versionId)}`;

  return (
    <>
      <button type="button" className="btn btn-secondary btn-small" aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}>
        {tx(locale, "미리보기", "Preview")}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        className="fixed inset-0 m-auto w-[min(72rem,calc(100%-2rem))] max-w-none overflow-hidden rounded-xl border border-line bg-white text-navy shadow-xl backdrop:bg-slate-950/60"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 id={titleId} className="min-w-0 break-words text-sm font-semibold">{fileName}</h2>
          <button type="button" className="btn btn-secondary btn-small shrink-0" onClick={() => dialog.current?.close()}>
            {tx(locale, "닫기", "Close")}
          </button>
        </div>
        {open && (
          <iframe className="block h-[72dvh] w-full bg-slate-50" title={fileName} src={`${url}?disposition=inline`} />
        )}
      </dialog>
    </>
  );
}
