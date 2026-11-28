import Link from "next/link";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/chrome";
import { resolveRecipients } from "@/lib/domain/recipients";
import { addDays, dateToUtcNoon, formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { tx, type Locale } from "@/lib/i18n";
import { defaultMsvEmail } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";

export const instant = false;

export default async function AdminHome() {
  const [locale, now] = await Promise.all([getLocale(), requestNow()]);
  const today = kolkataToday(now);
  const prisma = getPrisma();
  const [actionNeeded, overdue, visas, recent, failed] = await Promise.all([
    prisma.application.findMany({
      where: { isArchived: false, status: { in: ["CUSTOMER_ACTION_REQUIRED", "ADDITIONAL_DOCUMENTS", "VISIT_REQUIRED"] } },
      include: { company: true, applicant: true },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    prisma.application.findMany({
      where: {
        isArchived: false,
        nextActionDueOn: { lt: dateToUtcNoon(today) },
        stage: { not: "COMPLETED" },
        status: { notIn: ["REJECTED", "CANCELLED"] },
      },
      include: { company: true, applicant: true },
      orderBy: { nextActionDueOn: "asc" },
      take: 12,
    }),
    prisma.visaRecord.findMany({
      where: { isCurrent: true },
      include: { applicant: { include: { company: { include: { contacts: true } }, msvOwner: true } } },
      orderBy: { expiresOn: "asc" },
    }),
    prisma.application.findMany({
      include: { company: true, applicant: true },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    prisma.emailDelivery.findMany({
      where: { state: { in: ["FAILED", "UNCERTAIN"] } },
      include: { visa: { include: { applicant: { include: { company: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
  ]);
  const horizon = addDays(today, 45);
  const expiring = visas.filter((visa) => visa.expiresOn && utcDateToIso(visa.expiresOn) <= horizon);
  const missingExpiry = visas.filter((visa) => visa.notificationsEnabled && !visa.expiresOn);
  const missingRecipients = visas.filter((visa) => {
    if (!visa.notificationsEnabled || !visa.applicant.company.notificationsEnabled) return false;
    const recipients = resolveRecipients({
      companyNotificationsEnabled: true,
      companyEmails: visa.applicant.company.contacts.filter((contact) => contact.isNotificationRecipient).map((contact) => contact.email),
      overrideEmails: visa.applicant.overrideNotificationEmails,
      msvOwnerEmail: visa.applicant.msvOwner?.email ?? null,
      defaultMsvEmail: defaultMsvEmail(),
    });
    return recipients.missingCustomerRecipient;
  });

  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} eyebrow={tx(locale, "MSV 관리", "MSV admin")} title={tx(locale, "관리자 대시보드", "Administrator dashboard")} />
      <section className="grid gap-3 md:grid-cols-4">
        <Stat label={tx(locale, "고객 조치 필요", "Customer action")} value={actionNeeded.length} />
        <Stat label={tx(locale, "기한 초과", "Overdue")} value={overdue.length} />
        <Stat label={tx(locale, "비자 만료 임박·만료", "Visa expiry watch")} value={expiring.length} />
        <Stat label={tx(locale, "이메일 확인 필요", "Email follow-up")} value={failed.length + missingRecipients.length + missingExpiry.length} />
      </section>
      <Section title={tx(locale, "고객 조치 필요", "Customer action needed")}>
        {actionNeeded.map((item) => (
          <CaseRow key={item.id} locale={locale} id={item.id} company={item.company.publicName} name={item.applicant.fullName} status={item.status} />
        ))}
      </Section>
      <Section title={tx(locale, "기한이 지난 조치", "Overdue actions")}>
        {overdue.map((item) => (
          <CaseRow key={item.id} locale={locale} id={item.id} company={item.company.publicName} name={item.applicant.fullName} extra={item.nextActionDueOn ? formatIsoDate(utcDateToIso(item.nextActionDueOn), locale) : ""} status={item.status} />
        ))}
      </Section>
      <Section title={tx(locale, "비자 만료 임박 및 만료", "Visas expiring or expired")}>
        {expiring.map((visa) => (
          <p key={visa.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span>{visa.applicant.company.publicName} · {visa.applicant.fullName}</span>
            <ExpiryBadge locale={locale} expiresOn={visa.expiresOn ? utcDateToIso(visa.expiresOn) : null} today={today} />
          </p>
        ))}
      </Section>
      <Section title={tx(locale, "만료일 또는 수신자 설정 필요", "Missing expiry dates or recipients")}>
        {missingExpiry.map((visa) => (
          <p key={visa.id} className="text-sm">{visa.applicant.company.publicName} · {visa.applicant.fullName} · {tx(locale, "만료일 없음", "No expiry date")}</p>
        ))}
        {missingRecipients.map((visa) => (
          <p key={`${visa.id}-mail`} className="text-sm">{visa.applicant.company.publicName} · {visa.applicant.fullName} · {tx(locale, "고객 수신자 없음", "No customer recipient")}</p>
        ))}
      </Section>
      <Section title={tx(locale, "이메일 실패 및 확인 필요", "Failed or uncertain email")}>
        {failed.map((delivery) => (
          <p key={delivery.id} className="text-sm">
            <Link className="font-semibold text-blue" href={`/admin/notifications/${delivery.id}`}>
              {delivery.visa.applicant.company.publicName} · {delivery.recipientEmail} · {delivery.errorSummary || delivery.state}
            </Link>
          </p>
        ))}
      </Section>
      <Section title={tx(locale, "최근 업데이트", "Recent updates")}>
        {recent.map((item) => (
          <p key={item.id} className="text-sm">
            <Link className="font-semibold text-blue" href={`/admin/applications/${item.id}`}>{item.company.publicName} · {item.applicant.fullName}</Link>
            <span className="text-muted"> · {formatKolkataDateTime(item.updatedAt, locale)}</span>
          </p>
        ))}
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <article className="panel p-4"><p className="text-sm text-muted">{label}</p><p className="text-3xl font-bold text-navy">{value}</p></article>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel grid gap-2 p-4">
      <h2 className="font-bold text-navy">{title}</h2>
      {children}
    </section>
  );
}

function CaseRow({
  locale,
  id,
  company,
  name,
  extra,
  status,
}: {
  locale: Locale;
  id: string;
  company: string;
  name: string;
  extra?: string;
  status: "ON_TRACK" | "CUSTOMER_ACTION_REQUIRED" | "ADDITIONAL_DOCUMENTS" | "VISIT_REQUIRED" | "ON_HOLD" | "REJECTED" | "CANCELLED";
}) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <Link className="font-semibold text-blue" href={`/admin/applications/${id}`}>{company} · {name}</Link>
      <StatusBadge locale={locale} status={status} />
      {extra ? <span>{extra}</span> : null}
    </p>
  );
}
