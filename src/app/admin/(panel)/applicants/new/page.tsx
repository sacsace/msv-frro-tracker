import { VisaTypeField } from "@/components/visa-type-field";
import { ApplicantFields } from "@/components/applicant-fields";
import { PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { saveApplicant } from "@/server/actions/people";

export const instant = false;

export default async function NewApplicantPage() {
  const [locale, session] = await Promise.all([getLocale(), requireAdmin()]);
  const [companies, admins] = await Promise.all([
    getPrisma().company.findMany({ where: { deletedAt: null }, orderBy: { publicName: "asc" }, select: { id: true, publicName: true } }),
    getPrisma().adminUser.findMany({ where: { isActive: true, role: "ADMIN" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <PageHeader locale={locale} title={tx(locale, "신청자 등록", "Add applicant")} />
      <ActionForm action={saveApplicant} className="panel grid max-w-xl gap-4 p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <label className="field">
          <span>{tx(locale, "회사", "Company")}</span>
          <select className="control" name="companyId" required>
            <option value="">{tx(locale, "선택", "Select")}</option>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.publicName}</option>)}
          </select>
        </label>
        <ApplicantFields locale={locale} registration />
        <fieldset className="grid min-w-0 gap-3 border-t border-line pt-2 sm:grid-cols-2">
          <legend className="font-semibold text-navy">{tx(locale, "비자 정보", "Visa information")}</legend>
          <VisaTypeField locale={locale} required />
          <label className="field">
            <span>{tx(locale, "비자 시작일", "Visa start date")}</span>
            <input className="control" name="startsOn" type="date" required />
          </label>
          <label className="field">
            <span>{tx(locale, "비자 종료일", "Visa expiry date")}</span>
            <input className="control" name="expiresOn" type="date" required />
          </label>
        </fieldset>
        <label className="field">
          <span>{tx(locale, "MSV 담당자", "MSV officer")}</span>
          <select className="control" name="msvOwnerId" defaultValue="" required>
            <option value="">{tx(locale, "담당자 선택", "Select officer")}</option>
            {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "신청자별 대체 수신 이메일", "Applicant replacement recipients")}</span>
          <textarea className="control min-h-24" name="overrideNotificationEmails" required placeholder="one@example.com" />
        </label>
        <SubmitButton label={tx(locale, "저장", "Save")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
    </div>
  );
}
