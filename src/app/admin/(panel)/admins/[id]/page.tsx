import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireRoot } from "@/lib/session";
import { updateAdminAccount } from "@/server/actions/admins";

export const instant = false;

export default async function AdminEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ id }, query, locale, session] = await Promise.all([params, searchParams, getLocale(), requireRoot()]);
  const admin = await getPrisma().adminUser.findUnique({ where: { id } });
  if (!admin || admin.role === "ROOT") notFound();
  return (
    <div className="grid gap-3">
      <PageHeader locale={locale} eyebrow={tx(locale, "MSV 관리", "MSV admin")} title={admin.loginId} showBack />
      <Notice locale={locale} code={query.notice} />
      <ActionForm action={updateAdminAccount} className="panel grid max-w-xl gap-3 p-4">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <input type="hidden" name="adminId" value={admin.id} />
        <label className="field"><span>{tx(locale, "아이디", "ID")}</span><input className="control" name="loginId" required defaultValue={admin.loginId} /></label>
        <label className="field"><span>{tx(locale, "이름", "Name")}</span><input className="control" name="name" required defaultValue={admin.name} /></label>
        <label className="field"><span>{tx(locale, "이메일(선택)", "Email (optional)")}</span><input className="control" name="email" type="email" defaultValue={admin.email ?? ""} /></label>
        <label className="field">
          <span>{tx(locale, "새 비밀번호(선택)", "New password (optional)")}</span>
          <input className="control" name="password" type="password" minLength={8} placeholder={tx(locale, "비우면 유지", "Leave blank to keep")} />
        </label>
        <label className="flex items-center gap-2 text-sm"><input name="isActive" type="checkbox" defaultChecked={admin.isActive} /> {tx(locale, "계정 활성", "Account active")}</label>
        <SubmitButton label={tx(locale, "저장", "Save")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
    </div>
  );
}
