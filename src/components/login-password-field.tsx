"use client";

import { useId, useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function LoginPasswordField({ locale }: { locale: Locale }) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label htmlFor={inputId}>{tx(locale, "비밀번호", "Password")}</label>
      <div className="flex items-stretch gap-2">
        <input
          id={inputId}
          className="control min-w-0"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          required
          suppressHydrationWarning
        />
        <button
          type="button"
          className="btn btn-secondary shrink-0"
          aria-controls={inputId}
          aria-label={visible ? tx(locale, "비밀번호 숨기기", "Hide password") : tx(locale, "비밀번호 보기", "Show password")}
          onClick={() => setVisible((shown) => !shown)}
        >
          {visible ? tx(locale, "숨기기", "Hide") : tx(locale, "보기", "Show")}
        </button>
      </div>
    </div>
  );
}
