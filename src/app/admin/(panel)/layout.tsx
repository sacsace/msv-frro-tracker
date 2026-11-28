import { AdminNav } from "@/components/admin-nav";
import { LocaleSwitch, SiteFooter } from "@/components/chrome";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { adminLogout } from "@/server/actions/auth";
import { requireAdmin } from "@/lib/session";

export const instant = false;

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const [session, locale] = await Promise.all([requireAdmin(), getLocale()]);
  return (
    <div className="admin-shell flex min-h-screen flex-col gap-4 px-4 py-5">
      <header className="admin-topbar">
        <div className="admin-topbar-row">
          <div className="admin-topbar-brand">
            <p className="text-base font-bold text-navy">MSV FRRO Tracker</p>
            <p className="text-xs text-muted">{tx(locale, "관리자", "Administrator")} · {session.adminName}</p>
          </div>
          <div className="admin-topbar-actions">
            <LocaleSwitch locale={locale} />
            <form action={adminLogout}>
              <input type="hidden" name="csrf" value={session.csrfToken} />
              <button className="btn btn-secondary btn-small" type="submit">{tx(locale, "로그아웃", "Sign out")}</button>
            </form>
          </div>
        </div>
        <AdminNav locale={locale} isRoot={session.role === "ROOT"} />
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter locale={locale} />
    </div>
  );
}
