import Link from "next/link";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { formatIsoDate, formatKolkataDateTime, reminderDate, utcDateToIso, daysBetween, kolkataToday } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { deliveryStateLabel, kindLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import { sendTestEmail, setVisaNotifications } from "@/server/actions/notifications";

export const instant = false;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [locale, query, session, now] = await Promise.all([getLocale(), searchParams, requireAdmin(), requestNow()]);
  const [deliveries, visas] = await Promise.all([
    getPrisma().emailDelivery.findMany({
      include: { visa: { include: { applicant: { include: { company: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
    getPrisma().visaRecord.findMany({
      where: { isCurrent: true },
      include: { applicant: { include: { company: true } } },
      orderBy: { expiresOn: "asc" },
    }),
  ]);
  const today = kolkataToday(now);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={tx(locale, "이메일 알림", "Email notices")} />
      <Notice locale={locale} code={query.notice} />
      <ActionForm action={sendTestEmail} className="panel grid gap-3 p-4 md:grid-cols-3">
        <h2 className="font-bold text-navy md:col-span-3">{tx(locale, "테스트 발송", "Send a test")}</h2>
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <label className="field"><span>{tx(locale, "비자", "Visa")}</span>
          <select className="control" name="visaId" required>
            <option value="">{tx(locale, "선택", "Select")}</option>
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
        {visas.map((visa) => (
          <form key={visa.id} action={setVisaNotifications} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <input type="hidden" name="csrf" value={session.csrfToken} />
            <input type="hidden" name="visaId" value={visa.id} />
            {visa.notificationsEnabled ? null : <input type="hidden" name="notificationsEnabled" value="on" />}
            <span>{visa.applicant.company.publicName} · {visa.applicant.fullName} · {visa.expiresOn ? formatIsoDate(utcDateToIso(visa.expiresOn), locale) : tx(locale, "만료일 없음", "No expiry")} · {daysBetween(today, visa.expiresOn ? utcDateToIso(visa.expiresOn) : today)}{tx(locale, "일", " days")}</span>
            <button className="btn btn-secondary btn-small" type="submit">{visa.notificationsEnabled ? tx(locale, "알림 끄기", "Disable") : tx(locale, "알림 켜기", "Enable")}</button>
          </form>
        ))}
      </section>
    </div>
  );
}
