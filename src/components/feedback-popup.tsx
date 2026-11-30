"use client";

import { useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function FeedbackPopup({ locale, message, error = false }: {
  locale: Locale;
  message: string;
  error?: boolean;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[min(26rem,calc(100%-2rem))] items-start gap-3 rounded-xl border border-line bg-white p-4 shadow-lg sm:bottom-6 sm:right-6">
      <p role={error ? "alert" : "status"} className={`min-w-0 flex-1 break-words text-sm font-medium ${error ? "text-rose-900" : "text-green-900"}`}>
        {message}
      </p>
      <button type="button" className="btn btn-secondary btn-small shrink-0" onClick={() => setDismissed(true)}>
        {tx(locale, "닫기", "Close")}
      </button>
    </div>
  );
}
