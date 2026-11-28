import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { CompanyFields } from "@/components/company-fields";
import { addCompanyContact, deleteCompanyContact, updateCompany } from "@/server/actions/company";

export const instant = false;

export default async function CompanyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ id }, query, locale, session] = await Promise.all([params, searchParams, getLocale(), requireAdmin()]);
  const company = await getPrisma().company.findUnique({ where: { id }, include: { contacts: { orderBy: { name: "asc" } } } });
  if (!company) notFound();
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={company.publicName} />
      <Notice locale={locale} code={query.notice} />
      <ActionForm action={updateCompany} className="panel grid max-w-xl gap-4 p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <input type="hidden" name="companyId" value={company.id} />
        <CompanyFields locale={locale} company={company} />
        <p className="text-sm text-muted">{tx(locale, "비밀번호를 바꾸거나 접속을 끄면 기존 고객 접속이 종료됩니다.", "Changing the password or disabling access ends existing customer sessions.")}</p>
        <SubmitButton label={tx(locale, "수정", "Update")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
      <section className="panel grid gap-3 p-5">
        <h2 className="font-bold text-navy">{tx(locale, "고객 담당자와 알림 수신자", "Contacts and recipients")}</h2>
        <ul className="grid gap-2">
          {company.contacts.map((contact) => (
            <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{contact.name} · {contact.email} · {contact.isNotificationRecipient ? tx(locale, "수신", "Recipient") : tx(locale, "수신 안 함", "Not a recipient")}</span>
              <form action={deleteCompanyContact}>
                <input type="hidden" name="csrf" value={session.csrfToken} />
                <input type="hidden" name="contactId" value={contact.id} />
                <button className="btn btn-secondary btn-small" type="submit">{tx(locale, "삭제", "Remove")}</button>
              </form>
            </li>
          ))}
        </ul>
        <ActionForm action={addCompanyContact} className="grid gap-3 md:grid-cols-2">
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="companyId" value={company.id} />
          <label className="field"><span>{tx(locale, "이름", "Name")}</span><input className="control" name="name" required /></label>
          <label className="field"><span>{tx(locale, "이메일", "Email")}</span><input className="control" name="email" type="email" required /></label>
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input name="isNotificationRecipient" type="checkbox" defaultChecked /> {tx(locale, "알림 수신", "Send notices")}</label>
          <SubmitButton label={tx(locale, "수신자 추가", "Add recipient")} pendingLabel={tx(locale, "저장 중", "Saving")} />
        </ActionForm>
      </section>
    </div>
  );
}
