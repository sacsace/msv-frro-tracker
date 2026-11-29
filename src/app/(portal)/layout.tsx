import Link from "next/link";
import { LocaleSwitch, SiteFooter } from "@/components/chrome";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { customerLogout } from "@/server/actions/auth";
import { requireCustomer } from "@/lib/session";

export const instant = false;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [session, locale] = await Promise.all([requireCustomer(), getLocale()]);
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[86.4rem] flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard" className="text-xl font-bold text-navy">MSV FRRO Tracker System</Link>
          <p className="text-sm text-muted">{session.companyName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LocaleSwitch locale={locale} />
          <Link href="/dashboard/password" className="btn btn-secondary btn-small">{tx(locale, "비밀번호 변경", "Change password")}</Link>
          <form action={customerLogout}>
            <input type="hidden" name="csrf" value={session.csrfToken} />
            <button className="btn btn-secondary btn-small" type="submit">{tx(locale, "로그아웃", "Sign out")}</button>
          </form>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
