import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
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
  const actionWhere: Prisma.ApplicationWhereInput = { isArchived: false, applicant: { deletedAt: null, company: { deletedAt: null } }, status: { in: ["CUSTOMER_ACTION_REQUIRED", "ADDITIONAL_DOCUMENTS", "VISIT_REQUIRED"] } };
  const overdueWhere: Prisma.ApplicationWhereInput = {
    isArchived: false,
    applicant: { deletedAt: null, company: { deletedAt: null } },
    nextActionDueOn: { lt: dateToUtcNoon(today) },
    stage: { not: "COMPLETED" },
    status: { notIn: ["REJECTED", "CANCELLED"] },
  };
  const failedWhere: Prisma.EmailDeliveryWhereInput = { state: { in: ["FAILED", "UNCERTAIN"] }, visa: { applicant: { deletedAt: null, company: { deletedAt: null } } } };
  const [actionNeeded, overdue, visas, recent, failed, actionCount, overdueCount, failedCount] = await Promise.all([
    prisma.application.findMany({
      where: actionWhere,
      include: { company: true, applicant: true },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    prisma.application.findMany({
      where: overdueWhere,
      include: { company: true, applicant: true },
      orderBy: { nextActionDueOn: "asc" },
      take: 12,
    }),
    prisma.visaRecord.findMany({
      where: { isCurrent: true, applicant: { deletedAt: null, company: { deletedAt: null } } },
      include: { applicant: { include: { company: { include: { contacts: true } }, msvOwner: true } } },
      orderBy: { expiresOn: "asc" },
    }),
    prisma.application.findMany({
      where: { applicant: { deletedAt: null, company: { deletedAt: null } } },
      include: { company: true, applicant: true },
      orderBy: { updatedAt: "desc" },
      take: 8,
    }),
    prisma.emailDelivery.findMany({
      where: failedWhere,
      include: { visa: { include: { applicant: { include: { company: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    prisma.application.count({ where: actionWhere }),
    prisma.application.count({ where: overdueWhere }),
    prisma.emailDelivery.count({ where: failedWhere }),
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
      <h1 className="text-xl font-bold text-navy">{tx(locale, "관리자 대시보드", "Administrator dashboard")}</h1>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tx(locale, "고객 조치 필요", "Customer action")} value={actionCount} href="#customer-actions" />
        <Stat label={tx(locale, "기한 초과", "Overdue")} value={overdueCount} href="#overdue-actions" />
        <Stat label={tx(locale, "비자 만료 임박·만료", "Visa expiry watch")} value={expiring.length} href="#visa-expiry" />
        <Stat label={tx(locale, "이메일 확인 필요", "Email follow-up")} value={failedCount + missingRecipients.length + missingExpiry.length} href={failedCount ? "#email-errors" : "#visa-setup"} />
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section locale={locale} id="visa-expiry" count={expiring.length} title={tx(locale, "비자 만료 임박 및 만료", "Visas expiring or expired")}>
          {expiring.map((visa) => {
            const date = visa.expiresOn ? utcDateToIso(visa.expiresOn) : null;
            return (
              <DashboardRow key={visa.id} href={`/admin/applicants/${visa.applicant.id}`} name={visa.applicant.fullName} company={visa.applicant.company.publicName}>
                <ExpiryBadge locale={locale} expiresOn={date} today={today} />
                {date && <time dateTime={date} className="text-xs tabular-nums text-muted">{formatIsoDate(date, locale)}</time>}
              </DashboardRow>
            );
          })}
        </Section>
        <Section locale={locale} id="recent-updates" count={recent.length} title={tx(locale, "최근 업데이트", "Recent updates")}>
          {recent.map((item) => (
            <DashboardRow key={item.id} href={`/admin/applications/${item.id}`} name={item.applicant.fullName} company={item.company.publicName}>
              <time dateTime={item.updatedAt.toISOString()} className="text-xs tabular-nums text-muted">{formatKolkataDateTime(item.updatedAt, locale)}</time>
            </DashboardRow>
          ))}
        </Section>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Section locale={locale} id="customer-actions" count={actionCount} shown={actionNeeded.length} title={tx(locale, "고객 조치 필요", "Customer action needed")}>
          {actionNeeded.map((item) => (
            <CaseRow key={item.id} locale={locale} id={item.id} company={item.company.publicName} name={item.applicant.fullName} status={item.status} />
          ))}
        </Section>
        <Section locale={locale} id="overdue-actions" count={overdueCount} shown={overdue.length} title={tx(locale, "기한이 지난 조치", "Overdue actions")}>
          {overdue.map((item) => (
            <CaseRow key={item.id} locale={locale} id={item.id} company={item.company.publicName} name={item.applicant.fullName} extra={item.nextActionDueOn ? formatIsoDate(utcDateToIso(item.nextActionDueOn), locale) : ""} status={item.status} />
          ))}
        </Section>
        <section id="visa-setup" aria-labelledby="visa-setup-heading" className="panel min-w-0 scroll-mt-4">
          <h2 id="visa-setup-heading" className="border-b border-line px-4 py-3 text-sm font-bold text-navy">
            {tx(locale, "만료일 또는 수신자 설정 필요", "Missing expiry dates or recipients")}
          </h2>
          <div className="divide-y divide-line">
            {([
              [tx(locale, "만료일 없음", "No expiry date"), missingExpiry],
              [tx(locale, "고객 수신자 없음", "No customer recipient"), missingRecipients],
            ] as const).map(([label, records]) => {
              const count = tx(locale, `${records.length}건`, String(records.length));
              return records.length > 0 ? (
                <details key={label}>
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-navy hover:bg-slate-50">
                    <span className="ms-1">{label} · <span className="tabular-nums">{count}</span></span>
                  </summary>
                  <ul className="max-h-64 divide-y divide-line overflow-y-auto border-t border-line">
                    {records.map(({ id, applicant }) => (
                      <li key={id}>
                        <DashboardRow href={`/admin/applicants/${applicant.id}`} name={applicant.fullName} company={applicant.company.publicName} />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : (
                <p key={label} className="px-4 py-3 text-sm text-muted">{label} · {count}</p>
              );
            })}
          </div>
        </section>
        <Section locale={locale} id="email-errors" count={failedCount} shown={failed.length} title={tx(locale, "이메일 실패 및 확인 필요", "Failed or uncertain email")}>
          {failed.map((delivery) => (
            <p key={delivery.id} className="text-sm">
              <Link className="font-semibold text-blue" href={`/admin/notifications/${delivery.id}`}>
                {delivery.visa.applicant.company.publicName} · {delivery.recipientEmail} · {delivery.errorSummary || delivery.state}
              </Link>
            </p>
          ))}
        </Section>
      </div>
    </div>
  );
}

function DashboardRow({ href, name, company, children }: { href: string; name: string; company: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 hover:bg-slate-50 focus-visible:bg-slate-50">
      <span className="grid min-w-0 gap-0.5">
        <span className="break-words text-sm font-semibold text-navy">{name}</span>
        <span className="break-words text-xs text-muted">{company}</span>
      </span>
      {children && <span className="ml-auto flex flex-wrap items-center justify-end gap-2">{children}</span>}
    </Link>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <a href={href} className="panel flex flex-col justify-between gap-2 px-4 py-3 hover:border-blue">
      <span className="text-sm font-medium text-muted">{label}</span>
      <span className={`text-2xl font-bold tabular-nums ${value ? "text-navy" : "text-muted"}`}>{value}</span>
    </a>
  );
}

function Section({ locale, id, title, count, shown = count, children }: {
  locale: Locale;
  id: string;
  title: string;
  count: number;
  shown?: number;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={id + "-heading"} className="panel min-w-0 scroll-mt-4">
      <h2 id={id + "-heading"} className="border-b border-line px-4 py-3 text-sm font-bold text-navy">{title}</h2>
      <div className="grid divide-y divide-line [&>p]:break-words [&>p]:px-4 [&>p]:py-2.5">
        {count === 0 ? <p className="text-sm text-muted">{tx(locale, "해당 항목 없음", "No items")}</p> : children}
      </div>
      {count > shown && <p className="border-t border-line px-4 py-2 text-xs text-muted">{tx(locale, `전체 ${count}건 중 ${shown}건 표시`, `Showing ${shown} of ${count}`)}</p>}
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
