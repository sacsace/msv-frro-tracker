import Form from "next/form";
import Link from "next/link";
import { VisaNoticeSelection } from "@/components/visa-notice-selection";
import { CompanyFilter } from "@/components/company-filter";
import { Notice, PageHeader } from "@/components/chrome";
import { MailFormBoundary } from "@/components/mail-form-boundary";
import { ActionForm, SubmitButton } from "@/components/form";
import { formatIsoDate, formatKolkataDateTime, reminderDate, utcDateToIso, daysBetween, kolkataToday } from "@/lib/domain/dates";
import { emailRuntime } from "@/lib/env";
import { readMailSettings } from "@/lib/mail-settings";
import { getLocale } from "@/lib/locale";
import { deliveryStateLabel, kindLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import { saveCompanyNoticeSettings, saveMailSettings, sendTestEmail, testMailConnection } from "@/server/actions/notifications";

export const instant = false;

function EmailPanel({ title, children, status, open }: {
  title: string;
  children: React.ReactNode;
  status?: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details className="panel group" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-[inherit] px-4 py-3.5 text-navy hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-flex w-4 justify-center text-muted group-open:rotate-90">▸</span>
        <span className="flex-1 font-semibold">{title}</span>
        {status}
      </summary>
      <div className="grid gap-3 border-t border-line p-4">{children}</div>
    </details>
  );
}

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ notice?: string; companyId?: string; panel?: string }> }) {
  const [locale, query, session, now] = await Promise.all([getLocale(), searchParams, requireAdmin(), requestNow()]);
  const companyId = typeof query.companyId === "string" ? query.companyId : "";
  const prisma = getPrisma();
  const [deliveries, visas, companies, selectedCompany, mailSettings] = await Promise.all([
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
    readMailSettings(),
  ]);
  const runtime = emailRuntime();
  const live = mailSettings?.live ?? runtime.mode === "live";
  const sender = runtime.gmail ? runtime.from : mailSettings?.from ?? runtime.from;
  const replyTo = (mailSettings ? mailSettings.replyTo : runtime.replyTo) ?? "";
  const hasMailKey = Boolean(mailSettings?.encryptedApiKey || runtime.apiKey);
  const today = kolkataToday(now);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} eyebrow={tx(locale, "MSV 관리", "MSV admin")} title={tx(locale, "시스템 설정", "System settings")} />
      {query.notice === "mail-test" ? (
        <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">
          {tx(locale, "메일 제공자가 테스트 발송 요청을 접수했습니다. 테스트 수신함을 확인해 주세요.", "The email provider accepted the test. Check the recipient inbox.")}
        </p>
      ) : <Notice locale={locale} code={query.notice} />}
      <section className="grid gap-3" aria-labelledby="outbound-settings">
        <h2 id="outbound-settings" className="text-base font-semibold text-navy">{tx(locale, "시스템 메일", "System email")}</h2>
        <EmailPanel
          title={tx(locale, "메일 발송 설정", "Email sending settings")}
          open
          status={
            <span className={live ? "badge badge-green" : "badge badge-slate"}>
              {live ? tx(locale, "실제 발송", "Live sending") : tx(locale, "미리보기", "Preview")}
            </span>
          }
        >
          {session.role === "ROOT" && <MailFormBoundary>
            <ActionForm action={saveMailSettings} className="grid items-end gap-3 sm:grid-cols-2">
              <input type="hidden" name="csrf" value={session.csrfToken} />
              <input type="hidden" name="companyId" value={companyId} />
              <label className="field">
                <span>{tx(locale, "발신 주소", "Sender address")}</span>
                <input className="control" name="from" defaultValue={sender} readOnly={Boolean(runtime.gmail)} maxLength={400} required />
              </label>
              <label className="field">
                <span>{tx(locale, "회신 주소", "Reply-to address")}</span>
                <input className="control" name="replyTo" type="text" inputMode="email" placeholder={tx(locale, "여러 주소는 쉼표로 구분", "Separate multiple addresses with commas")} defaultValue={replyTo} />
              </label>
              {!runtime.gmail && <label className="field">
                <span>{tx(locale, "메일 API 키", "Email API key")}</span>
                <input className="control" name="apiKey" type="password" autoComplete="new-password" maxLength={512}
                  placeholder={hasMailKey ? tx(locale, "비워 두면 기존 키 사용", "Leave blank to keep existing key") : tx(locale, "API 키 입력", "Enter API key")} />
              </label>}
              <label className="flex min-h-9 items-center gap-2 text-sm">
                <input name="live" type="checkbox" defaultChecked={live} />
                {tx(locale, "실제 메일 발송 사용", "Enable live email sending")}
              </label>
              <div className="sm:col-span-2">
                <SubmitButton label={tx(locale, "발송 설정 저장", "Save sending settings")} pendingLabel={tx(locale, "저장 중", "Saving")} />
              </div>
            </ActionForm>
          </MailFormBoundary>}
          {session.role !== "ROOT" && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-muted">{tx(locale, "발신 주소", "Sender address")}</dt>
                <dd className="mt-1 break-words font-medium">{sender}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">{tx(locale, "회신 주소", "Reply-to address")}</dt>
                <dd className="mt-1 break-words font-medium">{replyTo || "—"}</dd>
              </div>
            </dl>
          )}
        </EmailPanel>
        <EmailPanel title={tx(locale, "메일 연결 테스트", "Email connection test")} open={query.notice === "mail-test" ? true : undefined}>
          <MailFormBoundary>
            <ActionForm action={testMailConnection} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <input type="hidden" name="csrf" value={session.csrfToken} />
              <input type="hidden" name="companyId" value={companyId} />
              <label className="field">
                <span>{tx(locale, "연결 테스트 수신 주소", "Connection test recipient")}</span>
                {process.env.NODE_ENV === "production" ? (
                  <input className="control" name="email" type="email" required />
                ) : (
                  <select className="control" name="email" required defaultValue={runtime.connectionTestAllowlist[0] ?? ""}>
                    <option value="">{tx(locale, "허용된 테스트 주소 선택", "Select an allowed test address")}</option>
                    {runtime.connectionTestAllowlist.map((address) => <option key={address} value={address}>{address}</option>)}
                  </select>
                )}
              </label>
              <SubmitButton label={tx(locale, "연결 테스트 발송", "Send connection test")} pendingLabel={tx(locale, "발송 중", "Sending")} />
              <p className="text-sm text-muted sm:col-span-2">{tx(locale, "저장된 발송 설정으로 테스트 메일을 보냅니다.", "Sends a test message using the saved sending settings.")}</p>
            </ActionForm>
          </MailFormBoundary>
        </EmailPanel>
      </section>

      <section className="grid gap-3" aria-labelledby="company-notices">
        <h2 id="company-notices" className="text-base font-semibold text-navy">{tx(locale, "회사별 알림 및 이력", "Company notices and history")}</h2>
        <div className="panel p-4">
          <Form action="/admin/notifications" scroll={false} className="flex flex-wrap items-end gap-2" key={companyId}>
            <label className="field min-w-0 flex-1 sm:max-w-xs">
              <span>{tx(locale, "회사", "Company")}</span>
              <CompanyFilter value={companyId}>
                <option value="">{tx(locale, "모든 회사", "All companies")}</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.publicName}</option>)}
              </CompanyFilter>
            </label>
            <button className="btn btn-secondary" type="submit">{tx(locale, "조회", "Apply")}</button>
          </Form>
        </div>
        <EmailPanel title={tx(locale, "회사 메일 설정", "Company email settings")} open={selectedCompany ? true : undefined}>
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
        </EmailPanel>
        <EmailPanel title={tx(locale, "비자 알림 설정", "Visa notice settings")} open={query.panel === "visa-alerts" ? true : undefined}>
          <VisaNoticeSelection
            key={companyId + ":" + visas.map((visa) => `${visa.id}:${visa.notificationsEnabled}`).join(",")}
            locale={locale}
            companyId={companyId}
            csrf={session.csrfToken}
            visas={visas.map((visa) => {
              const expiry = visa.expiresOn ? utcDateToIso(visa.expiresOn) : null;
              const dateLabel = expiry
                ? `${formatIsoDate(expiry, locale)} · ${daysBetween(today, expiry)}${tx(locale, "일", " days")}`
                : tx(locale, "만료일 없음", "No expiry");
              return {
                id: visa.id,
                label: `${visa.applicant.company.publicName} · ${visa.applicant.fullName} · ${dateLabel}`,
                enabled: visa.notificationsEnabled,
              };
            })}
          />
        </EmailPanel>
        <EmailPanel title={tx(locale, "비자 알림 테스트 발송", "Test visa notices")} open={query.notice === "test" ? true : undefined}>
          <MailFormBoundary>
            <ActionForm key={companyId} action={sendTestEmail} className="grid gap-3 md:grid-cols-3">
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
          </MailFormBoundary>
        </EmailPanel>
        <EmailPanel title={tx(locale, "발송 이력", "Delivery history")}
          status={<span className="text-sm text-muted">{tx(locale, `최근 ${deliveries.length}건`, `${deliveries.length} recent`)}</span>}>
          <div className="overflow-x-auto">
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
          </div>
        </EmailPanel>
      </section>
    </div>
  );
}
