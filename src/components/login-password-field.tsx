"use client";

import { useId, useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function LoginPasswordField({ locale }: { locale: Locale }) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="field login-password-field">
      <label htmlFor={inputId}>{tx(locale, "비밀번호", "Password")}</label>
      <div className="login-password-control">
        <input
          id={inputId}
          className="control"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          required
          suppressHydrationWarning
        />
        <button
          type="button"
          className="login-password-toggle"
          aria-controls={inputId}
          aria-label={visible ? tx(locale, "비밀번호 숨기기", "Hide password") : tx(locale, "비밀번호 보기", "Show password")}
          onClick={() => setVisible((shown) => !shown)}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.5" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
    </div>
  );
}
