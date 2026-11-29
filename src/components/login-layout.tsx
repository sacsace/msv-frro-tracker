import type { ReactNode } from "react";
import { LocaleSwitch, SiteFooter } from "@/components/chrome";
import type { Locale } from "@/lib/i18n";

export function LoginLayout({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <div className="login-shell" lang={locale}>
      <header className="login-bar">
        <span className="login-wordmark">MSV FRRO Tracker</span>
        <LocaleSwitch locale={locale} />
      </header>
      <main className="login-stage">
        <div className="login-body">{children}</div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
