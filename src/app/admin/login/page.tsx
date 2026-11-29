import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginLayout } from "@/components/login-layout";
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
    <LoginLayout locale={locale}>
      <h1 className="login-title">{tx(locale, "관리자 로그인", "Administrator sign-in")}</h1>
      <p className="login-lead">
        {tx(locale, "관리자 아이디와 비밀번호를 입력해 주세요.", "Enter your administrator ID and password.")}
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
      <p className="login-alt">
        <Link href="/">{tx(locale, "고객 로그인", "Client sign-in")}</Link>
      </p>
    </LoginLayout>
  );
}
