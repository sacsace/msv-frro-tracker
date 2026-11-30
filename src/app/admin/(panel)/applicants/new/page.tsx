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
      <PageHeader locale={locale} title={tx(locale, "신청자 등록", "Add applicant")} showBack />
      <ActionForm action={saveApplicant} className="panel grid gap-5 p-4 sm:p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="grid min-w-0 gap-4 sm:grid-cols-2" aria-labelledby="registration-applicant-info">
            <h2 id="registration-applicant-info" className="font-semibold text-navy sm:col-span-2">{tx(locale, "신청자 정보", "Applicant information")}</h2>
            <label className="field sm:col-span-2">
              <span>{tx(locale, "회사", "Company")}</span>
              <select className="control" name="companyId" required>
                <option value="">{tx(locale, "선택", "Select")}</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.publicName}</option>)}
              </select>
            </label>
            <ApplicantFields locale={locale} compact registration />
          </section>
          <section className="grid min-w-0 gap-4 border-t border-line pt-5 lg:border-t-0 lg:border-s lg:ps-6 lg:pt-0">
            <fieldset className="grid min-w-0 gap-3 pt-4 sm:grid-cols-2">
              <legend className="font-semibold text-navy">{tx(locale, "비자 정보", "Visa information")}</legend>
              <VisaTypeField locale={locale} required />
              <label className="field sm:col-span-2">
                <span>{tx(locale, "비자 번호", "Visa number")}</span>
                <input className="control" name="visaNumber" maxLength={120} />
              </label>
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
              <textarea className="control min-h-14" rows={2} name="overrideNotificationEmails" required placeholder="one@example.com" />
            </label>
          </section>
        </div>
        <div className="flex justify-end border-t border-line pt-4">
          <SubmitButton label={tx(locale, "저장", "Save")} pendingLabel={tx(locale, "저장 중", "Saving")} />
        </div>
      </ActionForm>
    </div>
  );
}
