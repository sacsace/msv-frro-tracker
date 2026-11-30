import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/chrome";
import { DocumentPreview } from "@/components/document-preview";
import { ActionForm, SubmitButton } from "@/components/form";
import { StatusBadge } from "@/components/badges";
import { ACTION_PARTIES, CASE_STATUSES, DOCUMENT_CATEGORIES, PROGRESS_STAGES } from "@/lib/domain/cases";
import { canPreviewMime } from "@/lib/domain/files";
import { formatIsoDate, formatKolkataDateTime, utcDateToIso, utcToKolkataLocalInput } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { categoryLabel, partyLabel, serviceLabel, stageLabel, statusLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireAdmin } from "@/lib/session";
import {
  addInternalNote,
  addProgressEvent,
  archiveApplication,
  changeApplicationStatus,
  setDocumentVisibility,
  uploadDocument,
} from "@/server/actions/application";

export const instant = false;

export default async function AdminApplicationPage({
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
  const application = await getPrisma().application.findUnique({
    where: { id },
    include: {
      company: true,
      applicant: { include: {
        visas: { where: { isCurrent: true }, take: 1, select: { expiresOn: true } },
      } },
      visa: true,
      msvOwner: true,
      events: { orderBy: { occurredAt: "desc" }, include: { createdBy: { select: { name: true } } } },
      notes: { orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } },
      documents: { include: { versions: { orderBy: { versionNumber: "desc" } } } },
    },
  });
  if (!application) notFound();
  const visaExpiry = (application.visa ?? application.applicant.visas[0])?.expiresOn;
  const csrf = session.csrfToken;
  const canMarkAdditionalSubmitted = !application.isArchived &&
    application.status !== "REJECTED" && application.status !== "CANCELLED" &&
    (application.stage === "APPLICATION_RECEIVED" || application.stage === "FRRO_REVIEW");
  const occurredAtDefault = utcToKolkataLocalInput(now);
  return (
    <div className="grid gap-5">
      <PageHeader locale={locale} eyebrow={application.company.publicName} title={application.applicant.fullName} showBack />
      <Notice locale={locale} code={query.notice} />
      <section className="panel grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">{serviceLabel(locale, application.serviceType)}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-navy">{stageLabel(locale, application.stage)}</span>
            {application.stage !== "COMPLETED" && <StatusBadge locale={locale} status={application.status} />}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm lg:grid-cols-4">
          {[
            [tx(locale, "업무 담당자", "MSV officer"), application.msvOwner?.name],
            [tx(locale, "다음 조치", "Next action"), application.nextAction],
            [tx(locale, "다음 조치 담당", "Next action owner"), application.nextActionParty ? partyLabel(locale, application.nextActionParty) : null],
            [tx(locale, "비자 만료", "Visa expiry"), visaExpiry ? formatIsoDate(utcDateToIso(visaExpiry), locale) : null],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted">{label}</dt>
              <dd className="mt-1 break-words font-medium">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <ActionForm action={changeApplicationStatus} className="panel grid min-w-0 gap-3 p-4 sm:grid-cols-2 sm:p-5">
          <h2 className="font-bold text-navy sm:col-span-2">{tx(locale, "단계와 상태 변경", "Change stage and status")}</h2>
          <input type="hidden" name="csrf" value={csrf} />
          <input type="hidden" name="applicationId" value={application.id} />
          <label className="field"><span>{tx(locale, "진행 단계", "Stage")}</span><select className="control" name="stage" defaultValue={application.stage}>{PROGRESS_STAGES.map((stage) => <option key={stage} value={stage}>{stageLabel(locale, stage)}</option>)}</select></label>
          <label className="field"><span>{tx(locale, "상태", "Status")}</span><select className="control" name="status" defaultValue={application.status}>{CASE_STATUSES.map((status) => <option key={status} value={status}>{statusLabel(locale, status)}</option>)}</select></label>
          <label className="field"><span>{tx(locale, "다음 조치", "Next action")}</span><input className="control" name="nextAction" defaultValue={application.nextAction ?? ""} /></label>
          <label className="field"><span>{tx(locale, "다음 조치 담당", "Next action owner")}</span><select className="control" name="nextActionParty" defaultValue={application.nextActionParty ?? ""}><option value="">{tx(locale, "미정", "Not set")}</option>{ACTION_PARTIES.map((party) => <option key={party} value={party}>{partyLabel(locale, party)}</option>)}</select></label>
          <label className="field"><span>{tx(locale, "조치 기한", "Due date")}</span><input className="control" name="nextActionDueOn" type="date" defaultValue={application.nextActionDueOn ? utcDateToIso(application.nextActionDueOn) : ""} /></label>
          <label className="field"><span>{tx(locale, "예상 완료일", "Estimated completion")}</span><input className="control" name="expectedCompletionOn" type="date" defaultValue={application.expectedCompletionOn ? utcDateToIso(application.expectedCompletionOn) : ""} /></label>
          <label className="field sm:col-span-2"><span>{tx(locale, "변경 메모 (선택)", "Change note (optional)")}</span><textarea className="control min-h-14" name="note" rows={2} /></label>
          <label className="flex items-center gap-2 text-sm"><input name="isCustomerVisible" type="checkbox" defaultChecked /> {tx(locale, "고객에게 공개", "Visible to the customer")}</label>
          <div className="sm:col-span-2"><SubmitButton label={tx(locale, "상태 저장", "Save status")} pendingLabel={tx(locale, "저장 중", "Saving")} /></div>
        </ActionForm>

        <div id="submitted-documents" className="panel min-w-0 scroll-mt-4 p-4 sm:p-5">
          <ActionForm action={uploadDocument} className="grid gap-3 sm:grid-cols-2">
            <h3 className="font-bold sm:col-span-2">{tx(locale, "제출 서류 업로드", "Upload submitted documents")}</h3>
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="applicationId" value={application.id} />
            <label className="field"><span>{tx(locale, "표시 제목", "Display title")}</span><input className="control" name="title" maxLength={200} placeholder={tx(locale, "비워 두면 파일명 사용", "Defaults to the file name")} /></label>
            <label className="field"><span>{tx(locale, "구분", "Category")}</span><select className="control" name="category" defaultValue="SUBMITTED">{DOCUMENT_CATEGORIES.map((category) => <option key={category} value={category}>{categoryLabel(locale, category)}</option>)}</select></label>
            <label className="field"><span>{tx(locale, "파일", "File")}</span><input className="control" name="file" type="file" required /></label>
            <label className="field"><span>{tx(locale, "실제 제출일", "Actual submission date")}</span><input className="control" name="submittedOn" type="date" /></label>
            <label className="field sm:col-span-2"><span>{tx(locale, "설명", "Description")}</span><textarea className="control" name="description" /></label>
            <label className="flex items-center gap-2 text-sm"><input name="isCustomerVisible" type="checkbox" defaultChecked /> {tx(locale, "고객에게 공개", "Visible to the customer")}</label>
            {canMarkAdditionalSubmitted && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input name="markAdditionalSubmitted" type="checkbox" />
                {tx(locale, "제출 완료 서류 업로드 시 단계를 추가 서류 제출로 변경", "Move to Additional documents submitted when uploading a submitted document")}
              </label>
            )}
            <div className="sm:col-span-2"><SubmitButton label={tx(locale, "업로드", "Upload")} pendingLabel={tx(locale, "업로드 중", "Uploading")} /></div>
          </ActionForm>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="panel grid min-w-0 gap-3 p-4 sm:p-5">
          <h2 className="border-b border-line pb-3 font-bold text-navy">{tx(locale, "진행 이력", "Progress history")}</h2>
          {application.events.length === 0 && <p className="text-sm text-muted">{tx(locale, "등록된 진행 이력이 없습니다.", "No progress updates yet.")}</p>}
          {application.events.map((event) => (
            <article key={event.id} className="grid gap-1 rounded-lg border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">{formatKolkataDateTime(event.occurredAt, locale)} · {event.createdBy?.name || "MSV"}</p>
                <span className={`badge ${event.isCustomerVisible ? "badge-blue" : "badge-slate"}`}>{event.isCustomerVisible ? tx(locale, "공개", "Published") : tx(locale, "비공개", "Private")}</span>
              </div>
              <h3 className="break-words font-bold text-navy">{event.title}</h3>
              {event.body.trim() !== event.title.trim() && <p className="whitespace-pre-wrap break-words">{event.body}</p>}
              {event.kind === "STATUS_CHANGE" ? <p className="mt-1 text-muted">{event.fromStage ? stageLabel(locale, event.fromStage) : "—"} → {event.toStage ? stageLabel(locale, event.toStage) : "—"}{event.toStatus && event.fromStatus !== event.toStatus ? ` · ${statusLabel(locale, event.toStatus)}` : ""}</p> : null}
            </article>
          ))}
          <details className="rounded-lg border border-line bg-slate-50 p-3">
            <summary className="cursor-pointer font-semibold text-navy">{tx(locale, "수동 이력 추가", "Add a manual update")}</summary>
            <ActionForm action={addProgressEvent} className="mt-3 grid gap-3">
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="applicationId" value={application.id} />
              <label className="field"><span>{tx(locale, "발생 일시 (인도 시간)", "Occurred at (India time)")}</span><input className="control" name="occurredAt" type="datetime-local" required defaultValue={occurredAtDefault} /></label>
              <label className="field"><span>{tx(locale, "제목", "Title")}</span><input className="control" name="title" required /></label>
              <label className="field"><span>{tx(locale, "내용", "Details")}</span><textarea className="control min-h-24" name="body" required /></label>
              <label className="field"><span>{tx(locale, "관련 단계", "Related stage")}</span><select className="control" name="stage" defaultValue=""><option value="">{tx(locale, "선택 안 함", "None")}</option>{PROGRESS_STAGES.map((stage) => <option key={stage} value={stage}>{stageLabel(locale, stage)}</option>)}</select></label>
              {application.documents.length > 0 && (
                <label className="field"><span>{tx(locale, "첨부할 서류 버전", "Attach document versions")}</span><select className="control" name="documentVersionId" multiple>{application.documents.flatMap((document) => document.versions.map((version) => <option key={version.id} value={version.id}>{document.title} v{version.versionNumber}</option>))}</select></label>
              )}
              <label className="flex items-center gap-2 text-sm"><input name="isCustomerVisible" type="checkbox" /> {tx(locale, "고객에게 공개", "Visible to the customer")}</label>
              <SubmitButton className="btn justify-self-end" label={tx(locale, "이력 저장", "Save update")} pendingLabel={tx(locale, "저장 중", "Saving")} />
            </ActionForm>
          </details>
        </section>
        <section className="panel grid min-w-0 gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <h2 className="font-bold text-navy">{tx(locale, "내부 메모", "Internal notes")}</h2>
            <span className="badge badge-slate">{tx(locale, "관리자 전용", "Admins only")}</span>
          </div>
          {application.notes.map((note) => (
            <article key={note.id} className="panel border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="text-muted">{formatKolkataDateTime(note.createdAt, locale)} · {note.createdBy.name}</p>
              <p className="whitespace-pre-wrap">{note.body}</p>
            </article>
          ))}
          <ActionForm action={addInternalNote} className="grid gap-3">
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="applicationId" value={application.id} />
            <label className="field"><span>{tx(locale, "새 메모", "New note")}</span><textarea className="control min-h-20" name="body" rows={3} required /></label>
            <SubmitButton className="btn justify-self-end" label={tx(locale, "메모 저장", "Save note")} pendingLabel={tx(locale, "저장 중", "Saving")} />
          </ActionForm>
        </section>
      </div>

      <section className="panel grid min-w-0 gap-3 p-4 sm:p-5">
        <h2 className="border-b border-line pb-3 font-bold text-navy">{tx(locale, "신청 건 서류", "Application documents")}</h2>
        {application.documents.length === 0 && <p className="text-sm text-muted">{tx(locale, "업로드된 서류가 없습니다.", "No documents uploaded yet.")}</p>}
        {application.documents.map((document) => (
          <article key={document.id} className="grid min-w-0 gap-3 rounded-lg border border-line p-3 sm:p-4">
            <div>
              <h3 className="font-bold">{document.title}</h3>
              <p className="text-sm text-muted">{categoryLabel(locale, document.category)}</p>
            </div>
            <ul className="grid gap-2">
              {document.versions.map((version) => (
                <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>v{version.versionNumber} · {version.originalFileName} · {version.isLatest ? tx(locale, "최신", "Latest") : tx(locale, "이전", "Previous")} · {version.isCustomerVisible ? tx(locale, "공개", "Published") : tx(locale, "비공개", "Private")}{version.submittedOn ? ` · ${tx(locale, "제출일", "Submitted")} ${formatIsoDate(utcDateToIso(version.submittedOn), locale)}` : ""}</span>
                  <span className="flex gap-2">
                    {canPreviewMime(version.mimeType) && <DocumentPreview locale={locale} versionId={version.id} fileName={version.originalFileName} />}
                    <a className="btn btn-secondary btn-small" href={`/files/${version.id}?disposition=attachment`}>{tx(locale, "다운로드", "Download")}</a>
                    <form action={setDocumentVisibility}>
                      <input type="hidden" name="csrf" value={csrf} />
                      <input type="hidden" name="versionId" value={version.id} />
                      <input type="hidden" name="isCustomerVisible" value={version.isCustomerVisible ? "" : "on"} />
                      <button className="btn btn-small" type="submit">{version.isCustomerVisible ? tx(locale, "비공개로", "Hide") : tx(locale, "공개로", "Publish")}</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
            <ActionForm action={uploadDocument} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="applicationId" value={application.id} />
              <input type="hidden" name="documentId" value={document.id} />
              <input type="hidden" name="title" value={document.title} />
              <input type="hidden" name="category" value={document.category} />
              <label className="field"><span>{tx(locale, "새 버전 파일", "New version file")}</span><input className="control" name="file" type="file" required /></label>
              <label className="field"><span>{tx(locale, "실제 제출일", "Actual submission date")}</span><input className="control" name="submittedOn" type="date" /></label>
              <label className="field md:col-span-2"><span>{tx(locale, "설명", "Description")}</span><input className="control" name="description" defaultValue={document.description ?? ""} /></label>
              <p className="text-sm text-muted md:col-span-2">{tx(locale, "새 버전은 기본적으로 비공개이며 이전 버전은 유지됩니다. 업로드만으로 제출 완료 처리되지 않습니다.", "A new version stays private until you publish it, and older versions are kept. Uploading does not mark the document as submitted.")}</p>
              <SubmitButton label={tx(locale, "버전 추가", "Add version")} pendingLabel={tx(locale, "업로드 중", "Uploading")} />
            </ActionForm>
          </article>
        ))}

      </section>

      <form action={archiveApplication} className="panel flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 sm:px-5">
        <input type="hidden" name="csrf" value={csrf} />
        <input type="hidden" name="applicationId" value={application.id} />
        {application.isArchived ? null : <input type="hidden" name="isArchived" value="on" />}
        <p className="text-sm">{application.isArchived ? tx(locale, "보관된 신청 건입니다.", "This case is archived.") : tx(locale, "보관하면 고객 목록에서 빠집니다.", "Archiving removes the case from the customer list.")}</p>
        <button className="btn btn-secondary ms-auto shrink-0" type="submit">{application.isArchived ? tx(locale, "보관 해제", "Restore") : tx(locale, "보관", "Archive")}</button>
      </form>
    </div>
  );
}
