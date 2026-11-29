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
        <ApplicantFields locale={locale} />
        <label className="field">
          <span>{tx(locale, "MSV 담당자", "MSV officer")}</span>
          <select className="control" name="msvOwnerId" defaultValue="">
            <option value="">{tx(locale, "기본 알림 메일 사용", "Use the default MSV mailbox")}</option>
            {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "신청자별 대체 수신 이메일", "Applicant replacement recipients")}</span>
          <textarea className="control min-h-24" name="overrideNotificationEmails" placeholder="one@example.com" />
        </label>
        <SubmitButton label={tx(locale, "저장", "Save")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
    </div>
  );
}
