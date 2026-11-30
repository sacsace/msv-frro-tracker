import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { buildReminderContent } from "@/lib/domain/email-template";
import { daysBetween, formatIsoDate, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { appUrl, defaultMsvEmail } from "@/lib/env";
import { getLocale } from "@/lib/locale";
import { deliveryStateLabel, kindLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import { manualResend, retryDelivery } from "@/server/actions/notifications";

export const instant = false;

export default async function NotificationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ id }, query, locale, session, now] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    requireAdmin(),
    requestNow(),
  ]);
  const delivery = await getPrisma().emailDelivery.findUnique({
    where: { id },
    include: {
      triggeredBy: { select: { name: true } },
      visa: { include: { applicant: { include: { company: true, msvOwner: true } } } },
    },
  });
  if (!delivery) notFound();
  const today = kolkataToday(now);
  const expiresOn = utcDateToIso(delivery.expiresOn);
  const content = buildReminderContent({
    locale: delivery.locale,
    kind: delivery.kind,
    companyName: delivery.visa.applicant.company.publicName,
    applicantName: delivery.visa.applicant.fullName,
    visaType: delivery.visa.visaType,
    expiresOnLabel: formatIsoDate(expiresOn, delivery.locale),
    daysRemaining: daysBetween(today, expiresOn),
    msvContactName: delivery.visa.applicant.msvOwner?.name ?? null,
    msvContactEmail: delivery.visa.applicant.msvOwner?.email ?? defaultMsvEmail(),
    loginUrl: appUrl(),
  });
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} title={delivery.recipientEmail} showBack />
      <Notice locale={locale} code={query.notice} />
      <section className="panel grid gap-2 p-4 text-sm">
        <p>{delivery.visa.applicant.company.publicName} · {delivery.visa.applicant.fullName}</p>
        <p>{kindLabel(locale, delivery.kind)} · {deliveryStateLabel(locale, delivery.state)} · {tx(locale, "시도", "Attempts")} {delivery.attemptCount}</p>
        <p>{delivery.errorSummary}</p>
        <p className="text-muted">{tx(locale, "제공자가 접수한 상태이며, 수신함 배달 완료를 의미하지 않습니다.", "Accepted means the provider took the message. It does not mean the inbox delivery was confirmed.")}</p>
        {delivery.triggeredBy ? <p>{tx(locale, "실행 관리자", "Administrator")} {delivery.triggeredBy.name} · {delivery.manualReason}</p> : null}
      </section>
      <section className="panel grid gap-2 p-4">
        <h2 className="font-bold">{tx(locale, "현재 내용 미리보기", "Current content preview")}</h2>
        <p className="text-sm font-semibold">{content.subject}</p>
        <iframe
          className="h-[42rem] w-full rounded-lg border border-line"
          title={tx(locale, "메일 디자인 미리보기", "Email design preview")}
          sandbox=""
          srcDoc={content.html}
        />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">{tx(locale, "텍스트 버전", "Plain text version")}</summary>
          <pre className="mt-2 whitespace-pre-wrap leading-6">{content.text}</pre>
        </details>
      </section>
      {delivery.state === "FAILED" || delivery.state === "PREVIEWED" ? (
        <form action={retryDelivery}>
          <input type="hidden" name="csrf" value={session.csrfToken} />
          <input type="hidden" name="deliveryId" value={delivery.id} />
          <button className="btn" type="submit">{tx(locale, "실패 건 재시도", "Retry failed send")}</button>
        </form>
      ) : null}
      <ActionForm action={manualResend} className="panel grid max-w-xl gap-3 p-4">
        <h2 className="font-bold">{tx(locale, "수동 재발송", "Send manually")}</h2>
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <input type="hidden" name="visaId" value={delivery.visaRecordId} />
        <input type="hidden" name="role" value={delivery.recipientRole} />
        <label className="field"><span>{tx(locale, "수신자", "Recipient")}</span><input className="control" name="email" type="email" defaultValue={delivery.recipientEmail} required /></label>
        <label className="field"><span>{tx(locale, "사유", "Reason")}</span><textarea className="control min-h-20" name="reason" required /></label>
        <label className="flex items-center gap-2 text-sm"><input name="confirmed" type="checkbox" required /> {tx(locale, "수신자와 위 내용을 확인했습니다.", "I have checked the recipient and the content above.")}</label>
        <SubmitButton label={tx(locale, "수동 발송", "Send manually")} pendingLabel={tx(locale, "발송 중", "Sending")} />
      </ActionForm>
    </div>
  );
}
