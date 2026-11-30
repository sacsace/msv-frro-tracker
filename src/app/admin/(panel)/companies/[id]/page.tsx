import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { companyListReturnTo } from "@/lib/domain/company-navigation";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { CompanyFields } from "@/components/company-fields";
import { addCompanyContact, deleteCompany, deleteCompanyContact, updateCompany } from "@/server/actions/company";

export const instant = false;

export default async function CompanyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; delete?: string; returnTo?: string }>;
}) {
  const [{ id }, query, locale, session] = await Promise.all([params, searchParams, getLocale(), requireAdmin()]);
  const company = await getPrisma().company.findUnique({ where: { id, deletedAt: null }, include: { contacts: { orderBy: { name: "asc" } } } });
  if (!company) notFound();
  const returnTo = companyListReturnTo(query.returnTo);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} eyebrow={tx(locale, "회사 관리", "Company management")} title={company.publicName} showBack />
      <Notice locale={locale} code={query.notice} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ActionForm action={updateCompany} className="panel grid min-w-0 gap-4 p-5">
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="companyId" value={company.id} />
          <h2 className="font-bold text-navy">{tx(locale, "회사 정보", "Company details")}</h2>
          <CompanyFields locale={locale} company={company} />
          <p className="text-sm text-muted">{tx(locale, "비밀번호를 바꾸거나 접속을 끄면 기존 고객 접속이 종료됩니다.", "Changing the password or disabling access ends existing customer sessions.")}</p>
          <SubmitButton label={tx(locale, "수정", "Update")} pendingLabel={tx(locale, "저장 중", "Saving")} className="btn justify-self-start" />
        </ActionForm>
        <section className="panel grid min-w-0 gap-4 p-5">
          <h2 className="font-bold text-navy">{tx(locale, "고객 담당자와 알림 수신자", "Contacts and recipients")}</h2>
          <ul className="divide-y divide-line">
            {company.contacts.length === 0 && <li className="py-2 text-sm text-muted">{tx(locale, "등록된 담당자가 없습니다.", "No contacts yet.")}</li>}
            {company.contacts.map((contact) => (
              <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{contact.name}</p>
                  <p className="break-words text-xs text-muted">{contact.email} · {contact.isNotificationRecipient ? tx(locale, "수신", "Recipient") : tx(locale, "수신 안 함", "Not a recipient")}</p>
                </div>
                <form action={deleteCompanyContact}>
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <input type="hidden" name="csrf" value={session.csrfToken} />
                  <input type="hidden" name="contactId" value={contact.id} />
                  <button className="btn btn-secondary btn-small" type="submit">{tx(locale, "삭제", "Remove")}</button>
                </form>
              </li>
            ))}
          </ul>
          <ActionForm action={addCompanyContact} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <input type="hidden" name="returnTo" value={returnTo} />
            <input type="hidden" name="csrf" value={session.csrfToken} />
            <input type="hidden" name="companyId" value={company.id} />
            <label className="field"><span>{tx(locale, "이름", "Name")}</span><input className="control" name="name" required /></label>
            <label className="field"><span>{tx(locale, "이메일", "Email")}</span><input className="control" name="email" type="email" required /></label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-1 xl:col-span-2"><input name="isNotificationRecipient" type="checkbox" defaultChecked /> {tx(locale, "알림 수신", "Send notices")}</label>
            <SubmitButton label={tx(locale, "수신자 추가", "Add recipient")} pendingLabel={tx(locale, "저장 중", "Saving")} />
          </ActionForm>
        </section>
      </div>
      <details id="delete-company" open={query.delete === "1" ? true : undefined} className="panel scroll-mt-4 p-5">
        <summary className="cursor-pointer font-semibold text-rose-900">{tx(locale, "회사 삭제", "Delete company")}</summary>
        <ActionForm action={deleteCompany} className="mt-3 grid max-w-xl gap-3">
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="companyId" value={company.id} />
          <p className="text-sm text-muted">{tx(locale, "회사가 목록에서 숨겨지고 고객 접속과 비자 알림이 종료됩니다. 회사와 관련 기록은 보존됩니다.", "The company is hidden and customer access and visa notices end. The company and related records are kept.")}</p>
          <label className="field">
            <span>{tx(locale, "확인하려면 공개용 회사명을 입력하세요.", "Enter the public company name to confirm.")}</span>
            <input className="control" name="confirmation" required maxLength={160} autoComplete="off" />
          </label>
          <SubmitButton className="btn justify-self-start bg-rose-800" label={tx(locale, "회사 삭제", "Delete company")} pendingLabel={tx(locale, "삭제 중", "Deleting")} />
        </ActionForm>
      </details>
    </div>
  );
}
