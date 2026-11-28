import { redirect } from "next/navigation";
import { LocaleSwitch, SiteFooter } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getAdminSession } from "@/lib/session";
import { adminLogin } from "@/server/actions/auth";

export const instant = false;

export default async function AdminLoginPage() {
  const locale = await getLocale();
  const session = await getAdminSession().catch(() => null);
  if (session) redirect("/admin");
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-blue">MSV</p>
          <h1 className="text-3xl font-bold text-navy">{tx(locale, "관리자 로그인", "Administrator sign-in")}</h1>
        </div>
        <LocaleSwitch locale={locale} />
      </div>
      <section className="panel grid gap-4 p-6">
        <p className="text-sm text-muted">
          {tx(locale, "회사 공용 비밀번호로는 관리자 화면에 들어갈 수 없습니다.", "A company password cannot open the administrator area.")}
        </p>
        <ActionForm action={adminLogin} className="grid gap-4">
          <label className="field">
            <span>{tx(locale, "아이디", "ID")}</span>
            <input className="control" name="loginId" type="text" autoComplete="username" required suppressHydrationWarning />
          </label>
          <label className="field">
            <span>{tx(locale, "비밀번호", "Password")}</span>
            <input className="control" name="password" type="password" autoComplete="current-password" required suppressHydrationWarning />
          </label>
          <SubmitButton label={tx(locale, "로그인", "Sign in")} pendingLabel={tx(locale, "확인 중", "Checking")} />
        </ActionForm>
      </section>
      <SiteFooter locale={locale} />
    </main>
  );
}
