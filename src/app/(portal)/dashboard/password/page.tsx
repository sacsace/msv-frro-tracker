import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { requireCustomer } from "@/lib/session";
import { changeCustomerPassword } from "@/server/actions/auth";

export const instant = false;

export default async function CustomerPasswordPage() {
  const [locale, session] = await Promise.all([getLocale(), requireCustomer()]);
  return (
    <section className="grid max-w-md gap-4">
      <h1 className="text-xl font-bold text-navy">{tx(locale, "회사 비밀번호 변경", "Change company password")}</h1>
      <ActionForm action={changeCustomerPassword} className="panel grid gap-4 p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <label className="field">
          <span>{tx(locale, "현재 비밀번호", "Current password")}</span>
          <input name="currentPassword" type="password" autoComplete="current-password" className="control" required maxLength={200} />
        </label>
        <label className="field">
          <span>{tx(locale, "새 비밀번호", "New password")}</span>
          <input name="newPassword" type="password" autoComplete="new-password" className="control" required minLength={8} maxLength={200} />
        </label>
        <label className="field">
          <span>{tx(locale, "새 비밀번호 확인", "Confirm new password")}</span>
          <input name="confirmPassword" type="password" autoComplete="new-password" className="control" required minLength={8} maxLength={200} />
        </label>
        <p className="text-sm text-muted">{tx(locale, "새 비밀번호는 8자 이상입니다. 변경하면 회사의 모든 고객 세션이 종료됩니다.", "Use at least 8 characters. Changing the password signs out all customer sessions for your company.")}</p>
        <div className="flex gap-2">
          <SubmitButton label={tx(locale, "비밀번호 변경", "Change password")} pendingLabel={tx(locale, "변경 중", "Changing")} />
          <Link href="/dashboard" className="btn btn-secondary">{tx(locale, "취소", "Cancel")}</Link>
        </div>
      </ActionForm>
    </section>
  );
}
