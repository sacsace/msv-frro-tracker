"use client";

import { tx, type Locale } from "@/lib/i18n";


export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const locale: Locale = "ko";
  return (
    <html lang="ko">
      <body className="grid min-h-screen place-items-center bg-white p-6 text-slate-900">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold">{tx(locale, "화면을 표시하지 못했습니다.", "This page could not be displayed.")}</h1>
          <button className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-white" type="button" onClick={() => reset()}>
            {tx(locale, "다시 시도", "Try again")}
          </button>
        </div>
      </body>
    </html>
  );
}
