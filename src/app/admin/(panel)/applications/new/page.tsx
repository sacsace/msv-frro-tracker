import { PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { LinkedRecords } from "@/components/linked-records";
import { ACTION_PARTIES, REGISTRATION_SERVICE_TYPES } from "@/lib/domain/cases";
import { formatIsoDate, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { partyLabel, serviceLabel, tx, visaTypeLabel } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { saveApplication } from "@/server/actions/application";

export const instant = false;

export default async function NewApplicationPage({
  searchParams,
}: {
  searchParams: Promise<{ applicantId?: string | string[] }>;
}) {
  const [locale, session, query] = await Promise.all([getLocale(), requireAdmin(), searchParams]);
  const [companies, applicants, visas, admins] = await Promise.all([
    getPrisma().company.findMany({ where: { deletedAt: null }, orderBy: { publicName: "asc" }, select: { id: true, publicName: true } }),
    getPrisma().applicant.findMany({ where: { deletedAt: null, company: { deletedAt: null } }, orderBy: { fullName: "asc" }, select: { id: true, companyId: true, fullName: true, englishName: true } }),
    getPrisma().visaRecord.findMany({ where: { applicant: { deletedAt: null, company: { deletedAt: null } } }, orderBy: { createdAt: "desc" }, select: { id: true, applicantId: true, visaType: true, expiresOn: true, isCurrent: true } }),
    getPrisma().adminUser.findMany({ where: { isActive: true, role: "ADMIN" }, select: { id: true, name: true } }),
  ]);
  const applicant = applicants.find((item) => item.id === query.applicantId);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={tx(locale, "신청 건 등록", "Add application")} showBack />
      <ActionForm action={saveApplication} className="panel grid gap-5 p-4 sm:p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <div className="grid min-w-0 items-start gap-x-6 gap-y-4 sm:grid-cols-2">
          <LinkedRecords
            locale={locale}
            companies={companies}
            applicants={applicants}
            visas={visas.map((visa) => ({
              id: visa.id,
              applicantId: visa.applicantId,
              label: `${visaTypeLabel(locale, visa.visaType) || tx(locale, "비자", "Visa")}${visa.expiresOn ? ` · ${formatIsoDate(utcDateToIso(visa.expiresOn), locale)}` : ""}${visa.isCurrent ? "" : ` · ${tx(locale, "종료", "Ended")}`}`,
            }))}
            defaults={{ companyId: applicant?.companyId ?? "", applicantId: applicant?.id ?? "", visaRecordId: "" }}
          />
          <label className="field">
            <span>{tx(locale, "업무 유형", "Service")}</span>
            <select className="control" name="serviceType" required>
              {REGISTRATION_SERVICE_TYPES.map((value) => <option key={value} value={value}>{serviceLabel(locale, value)}</option>)}
            </select>
          </label>
          <label className="field"><span>{tx(locale, "담당 FRRO 사무소", "FRRO office")}</span><input className="control" name="frroOffice" /></label>
          <label className="field"><span>{tx(locale, "신청번호", "Application number")}</span><input className="control" name="applicationNumber" /></label>
          <label className="field"><span>{tx(locale, "접수일", "Received date")}</span><input className="control" name="receivedOn" type="date" /></label>
          <label className="field">
            <span>{tx(locale, "MSV 담당자", "MSV officer")}</span>
            <select className="control" name="msvOwnerId" defaultValue="">
              <option value="">{tx(locale, "미지정", "Unassigned")}</option>
              {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
            </select>
          </label>
          <label className="field"><span>{tx(locale, "다음 조치", "Next action")}</span><input className="control" name="nextAction" /></label>
          <label className="field">
            <span>{tx(locale, "조치 담당", "Action owner")}</span>
            <select className="control" name="nextActionParty" defaultValue="">
              <option value="">{tx(locale, "미정", "Not set")}</option>
              {ACTION_PARTIES.map((value) => <option key={value} value={value}>{partyLabel(locale, value)}</option>)}
            </select>
          </label>
          <label className="field"><span>{tx(locale, "조치 기한", "Action due")}</span><input className="control" name="nextActionDueOn" type="date" /></label>
          <label className="field"><span>{tx(locale, "예상 완료일", "Estimated completion")}</span><input className="control" name="expectedCompletionOn" type="date" /></label>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
          <div className="grid gap-2">
            <label className="flex items-center gap-2 text-sm"><input name="isVisibleToCustomer" type="checkbox" defaultChecked /> {tx(locale, "고객에게 공개", "Visible to the customer")}</label>
            <p className="text-sm text-muted">{tx(locale, "신청번호와 접수일은 접수 전에 비워 둘 수 있습니다. 예상 완료일은 확정 일정이 아닙니다.", "The application number and received date can stay empty before filing. The estimated completion date is not a confirmed schedule.")}</p>
          </div>
          <SubmitButton className="btn ml-auto" label={tx(locale, "등록", "Create")} pendingLabel={tx(locale, "저장 중", "Saving")} />
        </div>
      </ActionForm>
    </div>
  );
}
