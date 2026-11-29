import Link from "next/link";
import { CompanyFilter } from "@/components/company-filter";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { formatIsoDate, formatKolkataDateTime, reminderDate, utcDateToIso, daysBetween, kolkataToday } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { deliveryStateLabel, kindLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import { saveCompanyNoticeSettings, sendTestEmail, setVisaNotifications } from "@/server/actions/notifications";

export const instant = false;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ notice?: string; companyId?: string }> }) {
  const [locale, query, session, now] = await Promise.all([getLocale(), searchParams, requireAdmin(), requestNow()]);
  const companyId = typeof query.companyId === "string" ? query.companyId : "";
  const prisma = getPrisma();
  const [deliveries, visas, companies, selectedCompany] = await Promise.all([
    prisma.emailDelivery.findMany({
      where: companyId ? { visa: { applicant: { companyId } } } : undefined,
      include: { visa: { include: { applicant: { include: { company: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    prisma.visaRecord.findMany({
      where: { isCurrent: true, applicant: { deletedAt: null, company: { deletedAt: null }, ...(companyId ? { companyId } : {}) } },
      include: { applicant: { include: { company: true } } },
      orderBy: { expiresOn: "asc" },
    }),
    prisma.company.findMany({
      where: { deletedAt: null },
      orderBy: { publicName: "asc" },
      select: { id: true, publicName: true },
    }),
    companyId ? prisma.company.findUnique({
      where: { id: companyId, deletedAt: null },
      select: {
        id: true,
        notificationLocale: true,
        notificationsEnabled: true,
        contacts: {
          where: { isNotificationRecipient: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true, email: true },
        },
      },
    }) : null,
  ]);
  const today = kolkataToday(now);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={tx(locale, "이메일 알림", "Email notices")} />
      <form method="get" className="panel flex flex-wrap items-end gap-2 p-4">
        <label className="field min-w-0 flex-1 sm:max-w-sm">
          <span>{tx(locale, "회사", "Company")}</span>
          <CompanyFilter value={companyId}>
            <option value="">{tx(locale, "모든 회사", "All companies")}</option>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.publicName}</option>)}
          </CompanyFilter>
        </label>
        <button className="btn btn-secondary" type="submit">{tx(locale, "조회", "Apply")}</button>
      </form>
      <Notice locale={locale} code={query.notice} />
      <section className="panel grid gap-3 p-4" aria-labelledby="company-notice-heading">
        <h2 id="company-notice-heading" className="font-bold text-navy">{tx(locale, "회사 메일 설정", "Company email settings")}</h2>
        {selectedCompany ? (
          <>
            <ActionForm key={selectedCompany.id} action={saveCompanyNoticeSettings} className="grid items-end gap-3 sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
              <input type="hidden" name="csrf" value={session.csrfToken} />
              <input type="hidden" name="companyId" value={selectedCompany.id} />
              <label className="field">
                <span>{tx(locale, "발송 언어", "Email language")}</span>
                <select name="notificationLocale" className="control" defaultValue={selectedCompany.notificationLocale} suppressHydrationWarning>
                  <option value="ko">한국어</option>
                  <option value="en">English</option>
                </select>
              </label>
              <label className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" name="notificationsEnabled" defaultChecked={selectedCompany.notificationsEnabled} suppressHydrationWarning />
                {tx(locale, "회사 고객에게 이메일 알림 발송", "Send email notices to company recipients")}
              </label>
              <SubmitButton label={tx(locale, "설정 저장", "Save settings")} pendingLabel={tx(locale, "저장 중", "Saving")} />
            </ActionForm>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
              <p className="break-words text-muted">
                {selectedCompany.contacts.length
                  ? selectedCompany.contacts.map((contact) => contact.name + " · " + contact.email).join(", ")
                  : tx(locale, "등록된 알림 수신자가 없습니다.", "No email recipients configured.")}
              </p>
              <Link className="btn btn-secondary btn-small" href={"/admin/companies/" + selectedCompany.id}>{tx(locale, "수신자 관리", "Manage recipients")}</Link>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">{tx(locale, "회사를 선택하면 메일 설정을 변경할 수 있습니다.", "Select a company to edit its email settings.")}</p>
        )}
      </section>
      <ActionForm key={companyId} action={sendTestEmail} className="panel grid gap-3 p-4 md:grid-cols-3">
        <h2 className="font-bold text-navy md:col-span-3">{tx(locale, "테스트 발송", "Send a test")}</h2>
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <input type="hidden" name="companyId" value={companyId} />
        <label className="field"><span>{tx(locale, "비자", "Visa")}</span>
          <select className="control" name="visaId" required>
            <option value="">{visas.length ? tx(locale, "선택", "Select") : tx(locale, "선택 가능한 비자가 없습니다.", "No visas available")}</option>
            {visas.map((visa) => <option key={visa.id} value={visa.id}>{visa.applicant.company.publicName} · {visa.applicant.fullName}</option>)}
          </select>
        </label>
        <label className="field"><span>{tx(locale, "테스트 수신 주소", "Test recipient")}</span><input className="control" name="email" type="email" required /></label>
        <div className="self-end"><SubmitButton label={tx(locale, "테스트 발송", "Send test")} pendingLabel={tx(locale, "발송 중", "Sending")} /></div>
        <p className="text-sm text-muted md:col-span-3">{tx(locale, "테스트 발송은 정기 알림의 발송 완료로 처리되지 않습니다. 개발 환경에서는 허용된 주소만 실제 발송됩니다.", "A test does not mark the scheduled notice as sent. Development only delivers to allowed addresses.")}</p>
      </ActionForm>
      <section className="panel overflow-auto p-4">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th>{tx(locale, "회사", "Company")}</th>
              <th>{tx(locale, "신청자", "Applicant")}</th>
              <th>{tx(locale, "만료일", "Expiry")}</th>
              <th>{tx(locale, "예정일", "Scheduled")}</th>
              <th>{tx(locale, "수신자", "Recipient")}</th>
              <th>{tx(locale, "유형", "Type")}</th>
              <th>{tx(locale, "상태", "Status")}</th>
              <th>{tx(locale, "재시도", "Retries")}</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.length === 0 && <tr><td colSpan={8} className="py-4 text-center text-muted">{tx(locale, "발송 이력이 없습니다.", "No delivery history.")}</td></tr>}
            {deliveries.map((delivery) => (
              <tr key={delivery.id} className="border-t border-line">
                <td className="py-2">{delivery.visa.applicant.company.publicName}</td>
                <td>{delivery.visa.applicant.fullName}</td>
                <td>{formatIsoDate(utcDateToIso(delivery.expiresOn), locale)}</td>
                <td>{formatIsoDate(reminderDate(utcDateToIso(delivery.expiresOn)), locale)}</td>
                <td><Link className="font-semibold text-blue" href={`/admin/notifications/${delivery.id}`}>{delivery.recipientEmail}</Link></td>
                <td>{kindLabel(locale, delivery.kind)}</td>
                <td>{deliveryStateLabel(locale, delivery.state)}{delivery.acceptedAt ? ` · ${formatKolkataDateTime(delivery.acceptedAt, locale)}` : ""}</td>
                <td>{delivery.attemptCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel grid gap-2 p-4">
        <h2 className="font-bold">{tx(locale, "알림 설정", "Notice settings")}</h2>
        {visas.length === 0 && <p className="text-sm text-muted">{tx(locale, "설정할 비자가 없습니다.", "No visas to configure.")}</p>}
        {visas.map((visa) => (
          <form key={visa.id} action={setVisaNotifications} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <input type="hidden" name="csrf" value={session.csrfToken} />
            <input type="hidden" name="visaId" value={visa.id} />
            <input type="hidden" name="companyId" value={companyId} />
            {visa.notificationsEnabled ? null : <input type="hidden" name="notificationsEnabled" value="on" />}
            <span>{visa.applicant.company.publicName} · {visa.applicant.fullName} · {visa.expiresOn ? formatIsoDate(utcDateToIso(visa.expiresOn), locale) : tx(locale, "만료일 없음", "No expiry")} · {daysBetween(today, visa.expiresOn ? utcDateToIso(visa.expiresOn) : today)}{tx(locale, "일", " days")}</span>
            <button className="btn btn-secondary btn-small" type="submit">{visa.notificationsEnabled ? tx(locale, "알림 끄기", "Disable") : tx(locale, "알림 켜기", "Enable")}</button>
          </form>
        ))}
      </section>
    </div>
  );
}
