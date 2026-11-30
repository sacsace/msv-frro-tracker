import { VisaTypeField } from "@/components/visa-type-field";
import { notFound } from "next/navigation";
import { ApplicantFields } from "@/components/applicant-fields";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { ExpiryBadge } from "@/components/badges";
import { formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { tx, visaTypeLabel } from "@/lib/i18n";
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
        visas: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
      },
    }),
    getPrisma().adminUser.findMany({ where: { isActive: true, role: "ADMIN" }, select: { id: true, name: true } }),
  ]);
  if (!applicant) notFound();
  const today = kolkataToday(now);
  const firstVisaId = applicant.visas.at(-1)?.id;
  const unlistedOwnerId = applicant.msvOwnerId && !admins.some((admin) => admin.id === applicant.msvOwnerId) ? applicant.msvOwnerId : null;
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} eyebrow={applicant.company.publicName} title={applicant.fullName} showBack />
      <Notice locale={locale} code={query.notice} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="panel min-w-0" aria-labelledby="applicant-info">
          <h2 id="applicant-info" className="border-b border-line px-4 py-3.5 text-base font-semibold text-navy sm:px-5">{tx(locale, "신청자 정보", "Applicant information")}</h2>
          <ActionForm action={saveApplicant} className="grid gap-x-4 gap-y-3 p-4 sm:grid-cols-2 sm:p-5">
            <input type="hidden" name="csrf" value={session.csrfToken} />
            <input type="hidden" name="applicantId" value={applicant.id} />
            <input type="hidden" name="companyId" value={applicant.companyId} />
            <ApplicantFields
              locale={locale}
              compact
              defaults={{
                fullName: applicant.fullName,
                englishName: applicant.englishName,
                nationality: applicant.nationality,
                passportNumber: applicant.passportNumber,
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
            <label className="field sm:col-span-2">
              <span>{tx(locale, "신청자별 대체 수신 이메일", "Applicant replacement recipients")}</span>
              <textarea className="control min-h-14" rows={2} name="overrideNotificationEmails" defaultValue={applicant.overrideNotificationEmails.join("\n")} />
            </label>
            <SubmitButton className="btn justify-self-end sm:col-span-2" label={tx(locale, "정보 저장", "Save information")} pendingLabel={tx(locale, "저장 중", "Saving")} />
          </ActionForm>
        </section>
        <section className="panel min-w-0" aria-labelledby="visa-records">
          <h2 id="visa-records" className="border-b border-line px-4 py-3.5 text-base font-semibold text-navy sm:px-5">{tx(locale, "비자 기록", "Visa records")}</h2>
          <div className="grid gap-3 p-4 sm:p-5">
            {applicant.visas.length === 0 && (
              <p className="text-sm text-muted">{tx(locale, "등록된 비자 기록이 없습니다.", "No visa records yet.")}</p>
            )}
            {applicant.visas.map((visa) => (
              <article key={visa.id} className="grid gap-3 rounded-lg border border-line p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{visaTypeLabel(locale, visa.visaType) || tx(locale, "종류 미입력", "Type not recorded")}</strong>
                  <ExpiryBadge locale={locale} expiresOn={visa.expiresOn ? utcDateToIso(visa.expiresOn) : null} today={today} />
                  {visa.isCurrent ? <span className="badge badge-blue">{tx(locale, "현재 관리 중", "Currently managed")}</span> : <span className="badge badge-slate">{tx(locale, "관리 종료", "Ended")}</span>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-slate-50 p-3 text-sm">
                  <div className="col-span-2">
                    <dt className="text-xs text-muted">{tx(locale, "비자 번호", "Visa number")}</dt>
                    <dd className="mt-1 break-words font-medium">{visa.visaNumber || "—"}</dd>
                  </div>
                  {([
                    [tx(locale, "비자 시작일", "Visa start"), visa.startsOn],
                    [tx(locale, "비자 만료일", "Visa expiry"), visa.expiresOn],
                    ...(visa.id === firstVisaId || visa.frroValidFrom || visa.frroValidTo ? [
                      [tx(locale, "RP 시작일", "RP valid from"), visa.frroValidFrom] as const,
                      [tx(locale, "RP 종료일", "RP valid to"), visa.frroValidTo] as const,
                    ] : []),
                  ] as const).map(([label, date]) => (
                    <div key={label}>
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="mt-1 font-medium tabular-nums">{date ? formatIsoDate(utcDateToIso(date), locale) : "—"}</dd>
                    </div>
                  ))}
                </dl>
                <details className="border-t border-slate-200 pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-navy">{tx(locale, "비자 정보 수정", "Edit visa details")}</summary>
                  <ActionForm action={saveVisa} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="csrf" value={session.csrfToken} />
                    <input type="hidden" name="applicantId" value={applicant.id} />
                    <input type="hidden" name="visaId" value={visa.id} />
                    <VisaTypeField locale={locale} visaType={visa.visaType} />
                    <label className="field sm:col-span-2">
                      <span>{tx(locale, "비자 번호", "Visa number")}</span>
                      <input className="control" name="visaNumber" maxLength={120} defaultValue={visa.visaNumber ?? ""} />
                    </label>
                    <label className="field"><span>{tx(locale, "비자 시작일", "Visa start date")}</span><input className="control" name="startsOn" type="date" defaultValue={visa.startsOn ? utcDateToIso(visa.startsOn) : ""} /></label>
                    <label className="field"><span>{tx(locale, "비자 만료일", "Visa expiry date")}</span><input className="control" name="expiresOn" type="date" defaultValue={visa.expiresOn ? utcDateToIso(visa.expiresOn) : ""} /></label>
                    {(visa.id === firstVisaId || visa.frroValidFrom || visa.frroValidTo) && <>
                      <label className="field"><span>{tx(locale, "RP 시작일", "RP Valid From")}</span><input className="control" name="frroValidFrom" type="date" defaultValue={visa.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : ""} /></label>
                      <label className="field"><span>{tx(locale, "RP 종료일", "RP Valid To")}</span><input className="control" name="frroValidTo" type="date" defaultValue={visa.frroValidTo ? utcDateToIso(visa.frroValidTo) : ""} /></label>
                    </>}
                    <label className="flex items-center gap-2 text-sm"><input name="isCurrent" type="checkbox" defaultChecked={visa.isCurrent} /> {tx(locale, "현재 관리 중인 비자로 지정", "Mark as the current visa")}</label>
                    <label className="flex items-center gap-2 text-sm"><input name="notificationsEnabled" type="checkbox" defaultChecked={visa.notificationsEnabled} /> {tx(locale, "만료 알림 사용", "Expiry notices enabled")}</label>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 sm:col-span-2">
                      {visa.isCurrent ? (
                        <button className="btn btn-secondary btn-small" type="submit" form={`end-visa-${visa.id}`}>{tx(locale, "관리 종료", "End management")}</button>
                      ) : (
                        <p className="text-sm text-muted">{tx(locale, "종료일", "Ended")} {visa.endedAt ? formatKolkataDateTime(visa.endedAt, locale) : "—"}</p>
                      )}
                      <div className="ml-auto">
                        <SubmitButton label={tx(locale, "비자 수정", "Update visa")} pendingLabel={tx(locale, "저장 중", "Saving")} />
                      </div>
                    </div>
                  </ActionForm>
                  {visa.isCurrent && (
                    <form id={`end-visa-${visa.id}`} action={endVisa}>
                      <input type="hidden" name="csrf" value={session.csrfToken} />
                      <input type="hidden" name="visaId" value={visa.id} />
                    </form>
                  )}
                </details>
              </article>
            ))}
            <details className="rounded-lg border border-line bg-slate-50 p-3 sm:p-4" open={applicant.visas.length === 0 ? true : undefined}>
              <summary className="cursor-pointer font-semibold text-navy">{tx(locale, "비자 추가 또는 갱신", "Add or renew a visa")}</summary>
              <ActionForm action={saveVisa} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="csrf" value={session.csrfToken} />
                <input type="hidden" name="applicantId" value={applicant.id} />
                <VisaTypeField locale={locale} />
                <label className="field sm:col-span-2">
                  <span>{tx(locale, "비자 번호", "Visa number")}</span>
                  <input className="control" name="visaNumber" maxLength={120} />
                </label>
                <label className="field"><span>{tx(locale, "비자 시작일", "Visa start date")}</span><input className="control" name="startsOn" type="date" /></label>
                <label className="field"><span>{tx(locale, "비자 만료일", "Visa expiry date")}</span><input className="control" name="expiresOn" type="date" /></label>
                {!firstVisaId && <>
                  <label className="field"><span>{tx(locale, "RP 시작일", "RP Valid From")}</span><input className="control" name="frroValidFrom" type="date" /></label>
                  <label className="field"><span>{tx(locale, "RP 종료일", "RP Valid To")}</span><input className="control" name="frroValidTo" type="date" /></label>
                </>}
                <label className="flex items-center gap-2 text-sm"><input name="isCurrent" type="checkbox" defaultChecked /> {tx(locale, "현재 관리 중인 비자로 지정", "Mark as the current visa")}</label>
                <label className="flex items-center gap-2 text-sm"><input name="notificationsEnabled" type="checkbox" defaultChecked /> {tx(locale, "만료 알림 사용", "Expiry notices enabled")}</label>
                <p className="text-sm text-muted sm:col-span-2">{tx(locale, "현재 비자로 저장하면 이전 현재 비자는 관리 종료되고, 보내지 않은 이전 알림은 취소됩니다.", "Saving this as current ends the previous current visa and cancels its unsent notices.")}</p>
                <SubmitButton className="btn justify-self-end sm:col-span-2" label={tx(locale, "비자 저장", "Save visa")} pendingLabel={tx(locale, "저장 중", "Saving")} />
              </ActionForm>
            </details>
          </div>
        </section>
      </div>
      <details id="delete-applicant" open={query.delete === "1" ? true : undefined} className="panel scroll-mt-4 p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold text-rose-900">{tx(locale, "신청자 삭제", "Delete applicant")}</summary>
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
