import Link from "next/link";
import { notFound } from "next/navigation";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
import { DocumentPreview } from "@/components/document-preview";
import { PROGRESS_STAGES } from "@/lib/domain/cases";
import { canPreviewMime } from "@/lib/domain/files";
import { formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { categoryLabel, partyLabel, serviceLabel, stageLabel, tx, visaTypeLabel } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireCustomer } from "@/lib/session";

export const instant = false;

export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, session, locale, now] = await Promise.all([params, requireCustomer(), getLocale(), requestNow()]);
  const application = await getPrisma().application.findFirst({
    where: {
      id,
      companyId: session.companyId,
      isVisibleToCustomer: true,
      isArchived: false,
      applicant: { deletedAt: null },
    },
    select: {
      id: true,
      serviceType: true,
      frroOffice: true,
      applicationNumber: true,
      receivedOn: true,
      stage: true,
      status: true,
      nextAction: true,
      nextActionParty: true,
      nextActionDueOn: true,
      expectedCompletionOn: true,
      updatedAt: true,
      applicant: { select: {
        fullName: true,
        nationality: true,
        visas: { where: { isCurrent: true }, take: 1, select: { visaType: true, expiresOn: true } },
      } },
      company: { select: { publicName: true } },
      msvOwner: { select: { name: true } },
      visa: { select: { visaType: true, expiresOn: true } },
      events: {
        where: { isCustomerVisible: true },
        orderBy: { occurredAt: "desc" },
        select: { id: true, occurredAt: true, title: true, body: true, stage: true, kind: true, fromStage: true, toStage: true, fromStatus: true, toStatus: true },
      },
      documents: {
        where: { versions: { some: { isCustomerVisible: true } } },
        select: {
          id: true,
          title: true,
          category: true,
          description: true,
          versions: {
            where: { isCustomerVisible: true },
            orderBy: { versionNumber: "desc" },
            select: {
              id: true,
              versionNumber: true,
              originalFileName: true,
              mimeType: true,
              uploadedAt: true,
              submittedOn: true,
            },
          },
        },
      },
    },
  });
  if (!application) notFound();
  const today = kolkataToday(now);
  const visa = application.visa ?? application.applicant.visas[0];
  const expires = visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null;
  const submissionStage = "ADDITIONAL_DOCUMENTS_SUBMITTED";
  const showSubmissionStage = application.stage === submissionStage || application.events.some(
    (event) => event.stage === submissionStage || event.fromStage === submissionStage || event.toStage === submissionStage,
  );
  const timelineStages = PROGRESS_STAGES.filter((stage) => stage !== submissionStage || showSubmissionStage);
  const currentIndex = timelineStages.indexOf(application.stage);

  return (
    <div className="case-detail grid min-w-0 gap-4 sm:gap-5">
      <Link className="w-fit text-sm font-medium text-blue hover:underline" href="/dashboard"><span aria-hidden="true">← </span>{tx(locale, "목록으로", "Back to list")}</Link>
      <section className="panel grid min-w-0 gap-4 p-4 sm:p-5" aria-labelledby="case-detail-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="case-detail-title" className="text-xl leading-tight font-semibold text-navy sm:text-2xl">{application.applicant.fullName}</h1>
            <p className="mt-1 text-sm text-muted">{serviceLabel(locale, application.serviceType)}</p>
          </div>
          <StatusBadge locale={locale} status={application.status} />
        </div>
        <dl className="grid gap-x-5 gap-y-3 border-y border-line py-3.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Info label={tx(locale, "현재 상황", "Current situation")} value={stageLabel(locale, application.stage)} />
          <Info label={tx(locale, "다음에 해야 할 일", "Next action")} value={application.nextAction || tx(locale, "등록된 조치 없음", "No action recorded")} />
          <Info label={tx(locale, "조치 담당", "Action owner")} value={application.nextActionParty ? partyLabel(locale, application.nextActionParty) : tx(locale, "미정", "Not set")} />
          {application.nextActionDueOn ? (
            <Info label={tx(locale, "조치 기한", "Action due")} value={formatIsoDate(utcDateToIso(application.nextActionDueOn), locale)} />
          ) : null}
        </dl>
        <ol className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${showSubmissionStage ? "lg:grid-cols-7" : "lg:grid-cols-6"}`}>
          {timelineStages.map((stage, index) => (
            <li key={stage} aria-current={index === currentIndex ? "step" : undefined} className={`flex min-w-0 items-start gap-2 rounded-md border px-2.5 py-2.5 text-[0.8125rem] leading-snug sm:items-center ${index === currentIndex ? "border-navy bg-navy text-white" : index < currentIndex ? "border-blue bg-blue/5 text-navy" : "border-line text-muted"}`}>
              <span aria-hidden="true" className="shrink-0 text-xs tabular-nums opacity-80">{index + 1}</span>
              <span className={index === currentIndex ? "font-semibold" : undefined}>{stageLabel(locale, stage)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="case-record-heading">
        <h2 id="case-record-heading" className="mb-3 border-b border-line pb-3 text-base font-semibold text-navy">{tx(locale, "신청 정보", "Application details")}</h2>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4">
          <Info label={tx(locale, "국적", "Nationality")} value={application.applicant.nationality} />
          <Info label={tx(locale, "담당 FRRO 사무소", "FRRO office")} value={application.frroOffice || "-"} />
          <Info label={tx(locale, "신청번호", "Application number")} value={application.applicationNumber || tx(locale, "미등록", "Not recorded")} />
          <Info label={tx(locale, "접수일", "Received")} value={application.receivedOn ? formatIsoDate(utcDateToIso(application.receivedOn), locale) : tx(locale, "미등록", "Not recorded")} />
          <Info label={tx(locale, "비자", "Visa")} value={visaTypeLabel(locale, visa?.visaType) || (visa ? tx(locale, "종류 미입력", "Type not recorded") : tx(locale, "등록된 비자 없음", "No visa recorded"))} />
          <div>
            <dt className="text-xs text-muted">{tx(locale, "비자 만료일", "Visa expiry")}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium">
              {expires ? formatIsoDate(expires, locale) : "-"}
              <ExpiryBadge locale={locale} expiresOn={expires} today={today} />
            </dd>
          </div>
          <Info label={tx(locale, "MSV 담당자", "MSV officer")} value={application.msvOwner?.name || "-"} />
          <Info label={tx(locale, "최근 업데이트", "Updated")} value={formatKolkataDateTime(application.updatedAt, locale)} />
          {application.expectedCompletionOn ? (
            <Info
              label={tx(locale, "예상 완료일", "Estimated completion")}
              value={`${formatIsoDate(utcDateToIso(application.expectedCompletionOn), locale)} · ${tx(locale, "예상 일정", "Estimate")}`}
            />
          ) : null}
        </dl>
      </section>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <section className="grid min-w-0 gap-2.5">
          <h2 className="text-base font-semibold text-navy">{tx(locale, "진행 이력", "Progress")}</h2>
          {application.events.length === 0 ? <p className="panel p-4 text-sm text-muted">{tx(locale, "공개된 이력이 없습니다.", "No published updates.")}</p> : null}
          <ol className="grid gap-3">
            {application.events.map((event) => (
              <li key={event.id} className="panel p-4">
                <p className="text-xs text-muted">{formatKolkataDateTime(event.occurredAt, locale)}</p>
                <h3 className="mt-1 text-sm font-semibold">{event.title}</h3>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{event.body}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="grid min-w-0 gap-2.5">
          <h2 className="text-base font-semibold text-navy">{tx(locale, "서류", "Documents")}</h2>
          {application.documents.every((document) => document.versions.length === 0) ? (
            <p className="panel p-4 text-sm text-muted">{tx(locale, "공개된 서류가 없습니다.", "No published documents.")}</p>
          ) : (
            <ul className="grid gap-3">
              {application.documents.flatMap((document) =>
                document.versions.map((version, index) => (
                  <li key={version.id} className="panel flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 break-words">
                      <p className="text-sm font-semibold">{document.title}</p>
                      <p className="text-sm text-muted">{categoryLabel(locale, document.category)} · v{version.versionNumber}{index === 0 ? ` · ${tx(locale, "최신 공개 버전", "Latest published version")}` : ""}</p>
                      <p className="text-sm">{version.originalFileName}</p>
                      {document.description ? <p className="text-sm text-muted">{document.description}</p> : null}
                      {version.submittedOn ? <p className="text-sm">{tx(locale, "제출일", "Submitted")} {formatIsoDate(utcDateToIso(version.submittedOn), locale)}</p> : null}
                    </div>
                    <div className="flex gap-2">
                      {canPreviewMime(version.mimeType) ? (
                        <DocumentPreview locale={locale} versionId={version.id} fileName={version.originalFileName} />
                      ) : null}
                      <a className="btn btn-small" href={`/files/${version.id}?disposition=attachment`}>{tx(locale, "다운로드", "Download")}</a>
                    </div>
                  </li>
                )),
              )}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm leading-snug font-medium">{value}</dd>
    </div>
  );
}
