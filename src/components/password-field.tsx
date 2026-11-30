"use client";

import { useId, useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function PasswordField({
  locale,
  label = tx(locale, "비밀번호", "Password"),
  autoComplete = "current-password",
  required = true,
  minLength,
  maxLength,
  hint,
}: {
  locale: Locale;
  label?: string;
  autoComplete?: "current-password" | "new-password";
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  hint?: string;
}) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="field password-field">
      <label htmlFor={inputId} className="text-xs font-semibold">{label}</label>
      <div className="password-control">
        <input
          id={inputId}
          className="control"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          aria-describedby={hint ? inputId + "-hint" : undefined}
          suppressHydrationWarning
        />
        <button
          type="button"
          className="password-toggle"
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
      {hint && <span id={inputId + "-hint"} className="text-muted">{hint}</span>}
    </div>
  );
}
