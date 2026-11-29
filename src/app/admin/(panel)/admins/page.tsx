import Link from "next/link";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { formatKolkataDateTime } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireRoot } from "@/lib/session";
import { createAdminAccount } from "@/server/actions/admins";

export const instant = false;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function AdminsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, session, query] = await Promise.all([getLocale(), requireRoot(), searchParams]);
  const admins = await getPrisma().adminUser.findMany({ orderBy: [{ role: "asc" }, { loginId: "asc" }] });
  return (
    <div className="grid gap-3">
      <PageHeader
        locale={locale}
        eyebrow={tx(locale, "MSV 관리", "MSV admin")}
        title={tx(locale, "관리자 계정", "Administrator accounts")}
      />
      <Notice locale={locale} code={one(query.notice)} />
      <p className="text-xs text-muted">
        {tx(
          locale,
          "root만 관리자 아이디를 발급하고 비밀번호를 재설정할 수 있습니다.",
          "Only root can issue administrator IDs and reset passwords.",
        )}
      </p>
      <ActionForm action={createAdminAccount} className="panel grid gap-3 p-4 md:grid-cols-2">
        <h2 className="font-bold text-navy md:col-span-2">{tx(locale, "관리자 계정 발급", "Issue an administrator ID")}</h2>
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <label className="field"><span>{tx(locale, "아이디", "ID")}</span><input className="control" name="loginId" required placeholder="msv.admin" /></label>
        <label className="field"><span>{tx(locale, "이름", "Name")}</span><input className="control" name="name" required /></label>
        <label className="field"><span>{tx(locale, "이메일(선택)", "Email (optional)")}</span><input className="control" name="email" type="email" /></label>
        <label className="field"><span>{tx(locale, "초기 비밀번호", "Initial password")}</span><input className="control" name="password" type="password" required minLength={8} /></label>
        <label className="flex items-center gap-2 text-sm md:col-span-2"><input name="isActive" type="checkbox" defaultChecked /> {tx(locale, "계정 활성", "Account active")}</label>
        <div className="md:col-span-2"><SubmitButton label={tx(locale, "계정 만들기", "Create account")} pendingLabel={tx(locale, "저장 중", "Saving")} /></div>
      </ActionForm>
      <div className="panel overflow-x-auto">
        <table className="data-table admin-table">
          <thead>
            <tr>
              <th>{tx(locale, "아이디", "ID")}</th>
              <th>{tx(locale, "이름", "Name")}</th>
              <th>{tx(locale, "이메일", "Email")}</th>
              <th>{tx(locale, "역할", "Role")}</th>
              <th>{tx(locale, "상태", "Status")}</th>
              <th>{tx(locale, "생성", "Created")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {admins.map((admin) => (
              <tr key={admin.id} className="bg-white">
                <td className="font-semibold">{admin.loginId}</td>
                <td>{admin.name}</td>
                <td>{admin.email || "-"}</td>
                <td>{admin.role === "ROOT" ? "ROOT" : tx(locale, "관리자", "Admin")}</td>
                <td>{admin.isActive ? tx(locale, "활성", "Active") : tx(locale, "비활성", "Inactive")}</td>
                <td className="tabular-nums">{formatKolkataDateTime(admin.createdAt, locale)}</td>
                <td>
                  <div className="admin-table-actions">
                    {admin.role === "ROOT" ? (
                      <span className="text-xs text-muted">{tx(locale, "보호됨", "Protected")}</span>
                    ) : (
                      <Link className="btn btn-secondary btn-small" href={`/admin/admins/${admin.id}`}>
                        {tx(locale, "수정", "Edit")}
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
