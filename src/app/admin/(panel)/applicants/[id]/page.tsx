import { notFound } from "next/navigation";
import { ApplicantFields } from "@/components/applicant-fields";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { ExpiryBadge } from "@/components/badges";
import { formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import { deleteApplicant, endVisa, saveApplicant, saveVisa } from "@/server/actions/people";

export const instant = false;

export default async function ApplicantDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; delete?: string }>;
}) {
  const [{ id }, query, locale, session, now] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    requireAdmin(),
    requestNow(),
  ]);
  const [applicant, admins] = await Promise.all([
    getPrisma().applicant.findUnique({
      where: { id, deletedAt: null, company: { deletedAt: null } },
      include: {
        company: true,
        visas: { orderBy: { createdAt: "desc" } },
      },
    }),
    getPrisma().adminUser.findMany({ where: { isActive: true, role: "ADMIN" }, select: { id: true, name: true } }),
  ]);
  if (!applicant) notFound();
  const today = kolkataToday(now);
  const unlistedOwnerId = applicant.msvOwnerId && !admins.some((admin) => admin.id === applicant.msvOwnerId) ? applicant.msvOwnerId : null;
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={applicant.fullName} />
      <Notice locale={locale} code={query.notice} />
      <ActionForm action={saveApplicant} className="panel grid max-w-xl gap-4 p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <input type="hidden" name="applicantId" value={applicant.id} />
        <input type="hidden" name="companyId" value={applicant.companyId} />
        <p className="text-sm text-muted">{applicant.company.publicName}</p>
        <ApplicantFields
          locale={locale}
          defaults={{
            listNo: applicant.listNo,
            fullName: applicant.fullName,
            englishName: applicant.englishName,
            nationality: applicant.nationality,
            rosterNote: applicant.rosterNote,
          }}
        />
        <label className="field">
          <span>{tx(locale, "MSV 담당자", "MSV officer")}</span>
          <select className="control" name="msvOwnerId" defaultValue={applicant.msvOwnerId ?? ""}>
            <option value="">{tx(locale, "기본 알림 메일 사용", "Use the default MSV mailbox")}</option>
            {unlistedOwnerId && <option value={unlistedOwnerId}>{tx(locale, "기존 설정 유지", "Keep current assignment")}</option>}
            {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "신청자별 대체 수신 이메일", "Applicant replacement recipients")}</span>
          <textarea className="control min-h-24" name="overrideNotificationEmails" defaultValue={applicant.overrideNotificationEmails.join("\n")} />
        </label>
        <SubmitButton label={tx(locale, "수정", "Update")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold text-navy">{tx(locale, "비자 기록", "Visa records")}</h2>
        {applicant.visas.map((visa) => (
          <article key={visa.id} className="panel grid gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{visa.visaType || tx(locale, "종류 미입력", "Type not recorded")}</strong>
              <ExpiryBadge locale={locale} expiresOn={visa.expiresOn ? utcDateToIso(visa.expiresOn) : null} today={today} />
              {visa.isCurrent ? <span className="badge badge-blue">{tx(locale, "현재 관리 중", "Currently managed")}</span> : <span className="badge badge-slate">{tx(locale, "관리 종료", "Ended")}</span>}
            </div>
            <ActionForm action={saveVisa} className="grid max-w-xl gap-3">
              <input type="hidden" name="csrf" value={session.csrfToken} />
              <input type="hidden" name="applicantId" value={applicant.id} />
              <input type="hidden" name="visaId" value={visa.id} />
              <label className="field"><span>{tx(locale, "비자 종류", "Visa type")}</span><input className="control" name="visaType" defaultValue={visa.visaType ?? ""} /></label>
              <label className="field"><span>{tx(locale, "비자 만료일", "Visa expiry date")}</span><input className="control" name="expiresOn" type="date" defaultValue={visa.expiresOn ? utcDateToIso(visa.expiresOn) : ""} /></label>
              <label className="field"><span>{tx(locale, "FRRO(RP) 시작일", "FRRO (RP) Valid From")}</span><input className="control" name="frroValidFrom" type="date" defaultValue={visa.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : ""} /></label>
              <label className="field"><span>{tx(locale, "FRRO(RP) 종료일", "FRRO (RP) Valid To")}</span><input className="control" name="frroValidTo" type="date" defaultValue={visa.frroValidTo ? utcDateToIso(visa.frroValidTo) : ""} /></label>
              <label className="flex items-center gap-2 text-sm"><input name="isCurrent" type="checkbox" defaultChecked={visa.isCurrent} /> {tx(locale, "현재 관리 중인 비자로 지정", "Mark as the current visa")}</label>
              <label className="flex items-center gap-2 text-sm"><input name="notificationsEnabled" type="checkbox" defaultChecked={visa.notificationsEnabled} /> {tx(locale, "만료 알림 사용", "Expiry notices enabled")}</label>
              <SubmitButton label={tx(locale, "비자 수정", "Update visa")} pendingLabel={tx(locale, "저장 중", "Saving")} />
            </ActionForm>
            {visa.isCurrent ? (
              <form action={endVisa}>
                <input type="hidden" name="csrf" value={session.csrfToken} />
                <input type="hidden" name="visaId" value={visa.id} />
                <button className="btn btn-secondary btn-small" type="submit">{tx(locale, "관리 종료", "End management")}</button>
              </form>
            ) : (
              <p className="text-sm text-muted">{tx(locale, "종료일", "Ended")} {visa.endedAt ? formatKolkataDateTime(visa.endedAt, locale) : "-"}</p>
            )}
          </article>
        ))}
        <ActionForm action={saveVisa} className="panel grid max-w-xl gap-3 p-4">
          <h3 className="font-bold">{tx(locale, "비자 추가 또는 갱신", "Add or renew a visa")}</h3>
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="applicantId" value={applicant.id} />
          <label className="field"><span>{tx(locale, "비자 종류", "Visa type")}</span><input className="control" name="visaType" /></label>
          <label className="field"><span>{tx(locale, "비자 만료일", "Visa expiry date")}</span><input className="control" name="expiresOn" type="date" /></label>
          <label className="field"><span>{tx(locale, "FRRO(RP) 시작일", "FRRO (RP) Valid From")}</span><input className="control" name="frroValidFrom" type="date" /></label>
          <label className="field"><span>{tx(locale, "FRRO(RP) 종료일", "FRRO (RP) Valid To")}</span><input className="control" name="frroValidTo" type="date" /></label>
          <label className="flex items-center gap-2 text-sm"><input name="isCurrent" type="checkbox" defaultChecked /> {tx(locale, "현재 관리 중인 비자로 지정", "Mark as the current visa")}</label>
          <label className="flex items-center gap-2 text-sm"><input name="notificationsEnabled" type="checkbox" defaultChecked /> {tx(locale, "만료 알림 사용", "Expiry notices enabled")}</label>
          <p className="text-sm text-muted">{tx(locale, "현재 비자로 저장하면 이전 현재 비자는 관리 종료되고, 보내지 않은 이전 알림은 취소됩니다.", "Saving this as current ends the previous current visa and cancels its unsent notices.")}</p>
          <SubmitButton label={tx(locale, "비자 저장", "Save visa")} pendingLabel={tx(locale, "저장 중", "Saving")} />
        </ActionForm>
      </section>
      <details id="delete-applicant" open={query.delete === "1" ? true : undefined} className="panel scroll-mt-4 p-5">
        <summary className="cursor-pointer font-semibold text-rose-900">{tx(locale, "신청자 삭제", "Delete applicant")}</summary>
        <ActionForm action={deleteApplicant} className="mt-3 grid max-w-xl gap-3">
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="applicantId" value={applicant.id} />
          <p className="text-sm text-muted">{tx(locale, "신청자가 목록과 고객 화면에서 숨겨지고 비자 알림이 중지됩니다. 기존 기록은 보존됩니다.", "The applicant is hidden from active lists and customer views, and visa notices stop. Existing records are kept.")}</p>
          <label className="field">
            <span>{tx(locale, "확인하려면 위에 표시된 신청자 이름을 입력하세요.", "Enter the applicant name shown above to confirm.")}</span>
            <input className="control" name="confirmation" required autoComplete="off" />
          </label>
          <SubmitButton className="btn justify-self-start bg-rose-800" label={tx(locale, "신청자 삭제", "Delete applicant")} pendingLabel={tx(locale, "삭제 중", "Deleting")} />
        </ActionForm>
      </details>
    </div>
  );
}
