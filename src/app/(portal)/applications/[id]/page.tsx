import Link from "next/link";
import { notFound } from "next/navigation";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
import { PROGRESS_STAGES } from "@/lib/domain/cases";
import { canPreviewMime } from "@/lib/domain/files";
import { formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { categoryLabel, partyLabel, serviceLabel, stageLabel, tx } from "@/lib/i18n";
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
      applicant: { select: { fullName: true, nationality: true } },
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
  const expires = application.visa?.expiresOn ? utcDateToIso(application.visa.expiresOn) : null;
  const submissionStage = "ADDITIONAL_DOCUMENTS_SUBMITTED";
  const showSubmissionStage = application.stage === submissionStage || application.events.some(
    (event) => event.stage === submissionStage || event.fromStage === submissionStage || event.toStage === submissionStage,
  );
  const timelineStages = PROGRESS_STAGES.filter((stage) => stage !== submissionStage || showSubmissionStage);
  const currentIndex = timelineStages.indexOf(application.stage);

  return (
    <div className="grid gap-5">
      <Link className="text-sm font-semibold text-blue" href="/dashboard">{tx(locale, "목록으로", "Back to list")}</Link>
      <section className="panel grid gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{application.company.publicName}</p>
            <h1 className="text-2xl font-bold text-navy">{application.applicant.fullName}</h1>
            <p className="text-muted">{serviceLabel(locale, application.serviceType)}</p>
          </div>
          <StatusBadge locale={locale} status={application.status} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Info label={tx(locale, "현재 상황", "Current situation")} value={stageLabel(locale, application.stage)} />
          <Info label={tx(locale, "다음에 해야 할 일", "Next action")} value={application.nextAction || tx(locale, "등록된 조치 없음", "No action recorded")} />
          <Info label={tx(locale, "조치 담당", "Action owner")} value={application.nextActionParty ? partyLabel(locale, application.nextActionParty) : tx(locale, "미정", "Not set")} />
          {application.nextActionDueOn ? (
            <Info label={tx(locale, "조치 기한", "Action due")} value={formatIsoDate(utcDateToIso(application.nextActionDueOn), locale)} />
          ) : null}
        </div>
        <ol className={`grid gap-2 sm:grid-cols-3 ${showSubmissionStage ? "lg:grid-cols-7" : "lg:grid-cols-6"}`}>
          {timelineStages.map((stage, index) => (
            <li key={stage} className={`rounded-xl border px-3 py-2 text-sm ${index === currentIndex ? "border-navy bg-navy text-white" : index < currentIndex ? "border-blue bg-blue/5 text-navy" : "border-line text-muted"}`}>
              <span className="block text-xs">{index + 1}</span>
              {stageLabel(locale, stage)}
            </li>
          ))}
        </ol>
      </section>
      <section className="panel grid gap-2 p-5 text-sm md:grid-cols-2">
        <Info label={tx(locale, "국적", "Nationality")} value={application.applicant.nationality} />
        <Info label={tx(locale, "담당 FRRO 사무소", "FRRO office")} value={application.frroOffice || "-"} />
        <Info label={tx(locale, "신청번호", "Application number")} value={application.applicationNumber || tx(locale, "접수 전", "Not received yet")} />
        <Info label={tx(locale, "접수일", "Received")} value={application.receivedOn ? formatIsoDate(utcDateToIso(application.receivedOn), locale) : tx(locale, "접수 전", "Not received yet")} />
        <Info label={tx(locale, "비자", "Visa")} value={application.visa?.visaType || tx(locale, "연결된 비자 없음", "No linked visa")} />
        <div>
          <p className="text-muted">{tx(locale, "비자 만료일", "Visa expiry")}</p>
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {expires ? formatIsoDate(expires, locale) : "-"}
            <ExpiryBadge locale={locale} expiresOn={expires} today={today} />
          </p>
        </div>
        <Info label={tx(locale, "MSV 담당자", "MSV officer")} value={application.msvOwner?.name || "-"} />
        <Info label={tx(locale, "최근 업데이트", "Updated")} value={formatKolkataDateTime(application.updatedAt, locale)} />
        {application.expectedCompletionOn ? (
          <Info
            label={tx(locale, "예상 완료일", "Estimated completion")}
            value={`${formatIsoDate(utcDateToIso(application.expectedCompletionOn), locale)} · ${tx(locale, "예상 일정", "Estimate")}`}
          />
        ) : null}
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold text-navy">{tx(locale, "진행 이력", "Progress")}</h2>
        {application.events.length === 0 ? <p className="panel p-5 text-muted">{tx(locale, "공개된 이력이 없습니다.", "No published updates.")}</p> : null}
        <ol className="grid gap-3">
          {application.events.map((event) => (
            <li key={event.id} className="panel p-4">
              <p className="text-sm text-muted">{formatKolkataDateTime(event.occurredAt, locale)}</p>
              <h3 className="font-bold">{event.title}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{event.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="grid gap-3">
        <h2 className="text-xl font-bold text-navy">{tx(locale, "서류", "Documents")}</h2>
        {application.documents.every((document) => document.versions.length === 0) ? (
          <p className="panel p-5 text-muted">{tx(locale, "공개된 서류가 없습니다.", "No published documents.")}</p>
        ) : (
          <ul className="grid gap-3">
            {application.documents.flatMap((document) =>
              document.versions.map((version, index) => (
                <li key={version.id} className="panel flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold">{document.title}</p>
                    <p className="text-sm text-muted">{categoryLabel(locale, document.category)} · v{version.versionNumber}{index === 0 ? ` · ${tx(locale, "최신 공개 버전", "Latest published version")}` : ""}</p>
                    <p className="text-sm">{version.originalFileName}</p>
                    {document.description ? <p className="text-sm text-muted">{document.description}</p> : null}
                    {version.submittedOn ? <p className="text-sm">{tx(locale, "제출일", "Submitted")} {formatIsoDate(utcDateToIso(version.submittedOn), locale)}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    {canPreviewMime(version.mimeType) ? (
                      <a className="btn btn-secondary btn-small" href={`/files/${version.id}?disposition=inline`} target="_blank" rel="noreferrer">{tx(locale, "미리보기", "Preview")}</a>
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
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted">{label}</p>
      <p className="font-semibold">{value}</p>
    </div>
  );
}
