import Form from "next/form";
import { CASE_STATUSES, isClosedStatus, isCompletedCase, PROGRESS_STAGES, SERVICE_TYPES } from "@/lib/domain/cases";
import Link from "next/link";
import { CompanyFilter } from "@/components/company-filter";
import { AdditionalDocumentUpload } from "@/components/additional-document-upload";
import { Notice, PageHeader } from "@/components/chrome";
import { StatusQuickUpdate } from "@/components/status-quick-update";
import { utcDateToIso } from "@/lib/domain/dates";
import { compareListNo, formatRosterDate, isRosterCompleteNote, matchesRosterSearch } from "@/lib/domain/roster";
import { getLocale } from "@/lib/locale";
import { serviceLabel, stageLabel, statusLabel, tx, visaTypeLabel } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export type ApplicantListQuery = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

const progressColumns = [
  ["koreanName", "이름 (한글)", "Name (Korean)"],
  ["englishName", "이름 (영문)", "Name (English)"],
  ["visaType", "비자 종류", "Visa Type"],
  ["expiry", "비자 만료일", "Visa Expiry Date"],
  ["frroStart", "RP 시작", "RP Valid From"],
  ["frroEnd", "RP 종료", "RP Valid To"],
  ["note", "비고", "Note"],
  ["application", "신청 건", "Applications"],
  ["company", "회사", "Company"],
] as const;

export async function ApplicantList({
  searchParams,
  progress = false,
}: {
  searchParams: Promise<ApplicantListQuery>;
  progress?: boolean;
}) {
  const [locale, query, session] = await Promise.all([getLocale(), searchParams, requireAdmin()]);
  const companyId = one(query.companyId);
  const name = one(query.name).trim();
  const serviceType = progress ? SERVICE_TYPES.find((type) => type === one(query.serviceType)) : undefined;
  const ownerId = progress ? one(query.ownerId) : "";
  const status = CASE_STATUSES.find((value) => progress && value === one(query.status));
  const stage = PROGRESS_STAGES.find((value) => progress && value === one(query.stage));
  const archived = progress && (one(query.archived) === "yes" || one(query.view) === "archived");
  const view = archived ? "archived" : "";
  const listPath = progress ? "/admin/applications" : "/admin/applicants";
  const sort = progress ? progressColumns.find(([key]) => key === one(query.sort))?.[0] : undefined;
  const direction = one(query.dir) === "desc" ? "desc" : "asc";
  const caseFilter = {
    isArchived: archived,
    company: { deletedAt: null, ...(companyId ? { id: companyId } : {}) },
    ...(ownerId ? { msvOwnerId: ownerId } : {}),
    ...(serviceType ? { serviceType } : {}),
    ...(status ? { status } : {}),
    ...(stage ? { stage } : {}),
  };
  const filters = new URLSearchParams();
  for (const [key, value] of Object.entries({ companyId, name, ownerId, serviceType, status, stage, view })) {
    if (value) filters.set(key, value);
  }
  const currentQuery = new URLSearchParams(filters);
  if (sort) {
    currentQuery.set("sort", sort);
    currentQuery.set("dir", direction);
  }
  const returnTo = `${listPath}${currentQuery.size ? `?${currentQuery}` : ""}`;
  const [companies, applicants, owners] = await Promise.all([
    getPrisma().company.findMany({ where: { deletedAt: null }, orderBy: { publicName: "asc" }, select: { id: true, publicName: true } }),
    getPrisma().applicant.findMany({
      where: {
        ...(archived ? {} : { deletedAt: null }),
        company: { deletedAt: null },
        ...(companyId ? { companyId } : {}),
        ...(progress ? { applications: { some: caseFilter } } : {}),
      },
      include: {
        company: { select: { publicName: true } },
        visas: { where: { isCurrent: true }, take: 1 },
        applications: {
          where: caseFilter,
          ...(progress ? {} : { take: 0 }),
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          select: {
            id: true, stage: true, status: true, serviceType: true, applicationNumber: true,
            visa: { select: { id: true, visaType: true, expiresOn: true } },
          },
        },
      },
    }),
    progress ? getPrisma().adminUser.findMany({
      where: { isActive: true, role: "ADMIN" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }) : [],
  ]);
  function displayNote(applicant: (typeof applicants)[number]) {
    const note = applicant.rosterNote;
    const application = applicant.applications[0];
    if (!progress || !application || !note || !/^(?:FRRO\s*(?:발급|신청)|PLI\s*Visa\s*(?:연장\s*)?신청)\s*완료$/i.test(note.trim())) {
      return note;
    }

    const service = application.serviceType === "FRRO_REGISTRATION"
      ? tx(locale, "RP 등록", "Residence permit registration")
      : serviceLabel(locale, application.serviceType);
    if (isCompletedCase(application)) return tx(locale, `${service} 완료`, `${service} completed`);
    if (isClosedStatus(application.status)) return `${service} · ${statusLabel(locale, application.status)}`;
    if (application.stage === "APPLICATION_RECEIVED") return tx(locale, `${service} 신청 접수 완료`, `${service} application received`);
    return `${service} · ${stageLabel(locale, application.stage)}`;
  }

  function sortValue(applicant: (typeof applicants)[number], key: NonNullable<typeof sort>) {
    const visa = applicant.visas[0];
    const application = applicant.applications[0];
    switch (key) {
      case "koreanName": return applicant.fullName;
      case "englishName": return applicant.englishName;
      case "visaType": return visa && visaTypeLabel(locale, visa.visaType);
      case "expiry": return visa?.expiresOn?.toISOString();
      case "frroStart": return visa?.frroValidFrom?.toISOString();
      case "frroEnd": return visa?.frroValidTo?.toISOString();
      case "note": return displayNote(applicant);
      case "application": return application && serviceLabel(locale, application.serviceType);
      case "company": return applicant.company.publicName;
    }
  }

  const rows = applicants
    .filter((applicant) => matchesRosterSearch(applicant, name))
    .sort((left, right) => {
      if (sort) {
        const a = sortValue(left, sort);
        const b = sortValue(right, sort);
        if (Boolean(a) !== Boolean(b)) return a ? -1 : 1;
        const comparison = (a ?? "").localeCompare(b ?? "", locale, { numeric: true });
        if (comparison) return direction === "asc" ? comparison : -comparison;
      }
      const byCompany = left.company.publicName.localeCompare(right.company.publicName, "ko");
      if (byCompany !== 0) return byCompany;
      const byList = compareListNo(left.listNo, right.listNo);
      if (byList !== 0) return byList;
      return left.fullName.localeCompare(right.fullName, "ko");
    });

  function renderDetailLink(applicant: (typeof rows)[number]) {
    const application = applicant.applications[0];
    const href = progress && application
      ? `/admin/applications/${application.id}`
      : `/admin/applicants/${applicant.id}`;
    return (
      <Link className="font-semibold hover:underline after:absolute after:inset-0 after:cursor-pointer" href={href}>
        {applicant.fullName}
      </Link>
    );
  }

  function renderCases(applicant: (typeof rows)[number]) {
    if (!applicant.applications.length) {
      return <span className="text-muted">{tx(locale, "신청 건 없음", "No applications")}</span>;
    }
    return (
      <ul className="grid min-w-52 gap-2 divide-y divide-slate-200">
        {applicant.applications.map((application) => (
          <li key={application.id} className="grid gap-1 pt-2 first:pt-0">
            <Link className="relative z-10 font-semibold text-blue hover:underline" href={`/admin/applications/${application.id}`}>
              {serviceLabel(locale, application.serviceType)}
              {application.applicationNumber && ` · ${application.applicationNumber}`}
            </Link>
            <span className="text-xs text-muted">
              {stageLabel(locale, application.stage)} · {statusLabel(locale, application.status)}
            </span>
            {application.visa && application.visa.id !== applicant.visas[0]?.id && (
              <span className="text-xs text-muted">
                {tx(locale, "연결 비자", "Linked visa")} · {visaTypeLabel(locale, application.visa.visaType) || "-"}
                {" · "}{formatRosterDate(application.visa.expiresOn ? utcDateToIso(application.visa.expiresOn) : null)}
              </span>
            )}
            {!archived && <Link className="relative z-10 w-fit text-xs text-blue underline-offset-2 hover:underline" href={`/admin/applications/${application.id}#submitted-documents`}>
              {tx(locale, "제출 서류 업로드", "Upload submitted documents")}
            </Link>}
            {!archived && <details className="relative z-10 text-xs">
              <summary className="cursor-pointer py-1 text-muted">{tx(locale, "상태 변경·서류 업로드", "Update status or upload documents")}</summary>
              <div className="grid gap-2 pt-2">
                <StatusQuickUpdate
                  locale={locale}
                  csrfToken={session.csrfToken}
                  applicationId={application.id}
                  stage={application.stage}
                  status={application.status}
                  returnTo={returnTo}
                />
                <AdditionalDocumentUpload
                  locale={locale}
                  csrfToken={session.csrfToken}
                  applicationId={application.id}
                  returnTo={returnTo}
                />
              </div>
            </details>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="grid gap-3">
      <PageHeader
        locale={locale}
        eyebrow={tx(locale, "MSV 관리", "MSV admin")}
        title={progress ? tx(locale, "FRRO 진행 상황", "FRRO progress") : tx(locale, "신청자 관리", "Applicant management")}
        action={progress ? (
          <Link className="btn" href="/admin/applications/new">{tx(locale, "신청 건 등록", "Add application")}</Link>
        ) : (
          <Link className="btn" href="/admin/applicants/new">{tx(locale, "신청자 등록", "Add applicant")}</Link>
        )}
      />
      <Notice locale={locale} code={one(query.notice)} />
      <Form className={`panel grid gap-2 p-3 sm:grid-cols-2 ${progress ? "xl:grid-cols-4" : "md:grid-cols-[1fr_1fr_auto]"}`} action={listPath} scroll={false} key={returnTo}>
        {sort && <><input type="hidden" name="sort" value={sort} /><input type="hidden" name="dir" value={direction} /></>}
        <label className="field">
          <span>{tx(locale, "회사", "Company")}</span>
          <CompanyFilter value={companyId}>
            <option value="">{tx(locale, "모든 회사", "All companies")}</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>{company.publicName}</option>
            ))}
          </CompanyFilter>
        </label>
        <label className="field">
          <span>{tx(locale, "이름·회사명·명부 번호 검색", "Search name, company, or roster number")}</span>
          <input className="control" type="search" name="name" defaultValue={name} suppressHydrationWarning />
        </label>
        {progress && (<>
          <label className="field">
            <span>{tx(locale, "업무 유형", "Service type")}</span>
            <select className="control" name="serviceType" defaultValue={serviceType ?? ""} suppressHydrationWarning>
              <option value="">{tx(locale, "모든 업무 유형", "All service types")}</option>
              {SERVICE_TYPES.map((type) => <option key={type} value={type}>{serviceLabel(locale, type)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{tx(locale, "신청 건 담당자", "Application officer")}</span>
            <select className="control" name="ownerId" defaultValue={ownerId} suppressHydrationWarning>
              <option value="">{tx(locale, "모든 담당자", "All officers")}</option>
              {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{tx(locale, "진행 단계", "Stage")}</span>
            <select className="control" name="stage" defaultValue={stage ?? ""} suppressHydrationWarning>
              <option value="">{tx(locale, "모든 단계", "All stages")}</option>
              {PROGRESS_STAGES.map((value) => <option key={value} value={value}>{stageLabel(locale, value)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{tx(locale, "진행 상태", "Status")}</span>
            <select className="control" name="status" defaultValue={status ?? ""} suppressHydrationWarning>
              <option value="">{tx(locale, "모든 상태", "All statuses")}</option>
              {CASE_STATUSES.map((value) => <option key={value} value={value}>{statusLabel(locale, value)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{tx(locale, "목록 보기", "View")}</span>
            <select className="control" name="view" defaultValue={archived ? "archived" : view} suppressHydrationWarning>
              <option value="">{tx(locale, "보관 제외", "Hide archived")}</option>
              <option value="archived">{tx(locale, "보관된 신청 건", "Archived applications")}</option>
            </select>
          </label>
        </>)}
        <div className="flex items-end gap-2">
          {filters.size > 0 && <Link className="btn btn-secondary shrink-0" href={listPath} scroll={false}>{tx(locale, "초기화", "Clear")}</Link>}
          <button className="btn w-full" type="submit">{tx(locale, "검색", "Search")}</button>
        </div>
      </Form>
      {filters.size > 0 && <p className="text-sm text-muted">{tx(locale, `검색 결과 ${rows.length}명`, `${rows.length} matching applicants`)}</p>}
      {rows.length === 0 ? (
        <p className="panel p-6 text-center text-muted">{progress ? tx(locale, "표시할 신청 건이 없습니다.", "There are no applications to show.") : tx(locale, "표시할 신청자가 없습니다.", "There are no applicants to show.")}</p>
      ) : (
        <>
          <div className="panel hidden overflow-x-auto lg:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tx(locale, "순번", "No.")}</th>
                  {progressColumns.map(([key, ko, en]) => {
                    if (!progress) return key === "application" ? null : <th key={key} scope="col">{tx(locale, ko, en)}</th>;
                    const active = key === sort;
                    const next = new URLSearchParams(filters);
                    next.set("sort", key);
                    next.set("dir", active && direction === "asc" ? "desc" : "asc");
                    return (
                      <th key={key} scope="col" aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                        <Link href={`${listPath}?${next}`} scroll={false} className="inline-flex items-center gap-1 whitespace-nowrap hover:underline">
                          {tx(locale, ko, en)}
                          <span aria-hidden="true">{active ? (direction === "asc" ? "↑" : "↓") : "↕"}</span>
                        </Link>
                      </th>
                    );
                  })}
                  {!progress && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map((applicant, index) => {
                  const visa = applicant.visas[0];
                  const complete = isRosterCompleteNote(applicant.rosterNote);
                  return (
                    <tr key={applicant.id} className={`${complete ? "bg-emerald-50" : "bg-white"} relative isolate hover:bg-slate-50 focus-within:bg-slate-50`}>
                      <td className="font-semibold tabular-nums">{index + 1}</td>
                      <td className="font-semibold">
                        {renderDetailLink(applicant)}
                      </td>
                      <td>{applicant.englishName || "-"}</td>
                      <td>{visaTypeLabel(locale, visa?.visaType) || "-"}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null)}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : null)}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.frroValidTo ? utcDateToIso(visa.frroValidTo) : null)}</td>
                      <td>{displayNote(applicant) || "-"}</td>
                      {progress && <td>{renderCases(applicant)}</td>}
                      <td className="text-muted">{applicant.company.publicName}</td>
                      {!progress && <td className="w-px whitespace-nowrap text-right">
                        <div className="ml-auto flex w-max items-center gap-1.5">
                          <Link className="btn btn-secondary btn-small relative z-10 shrink-0 whitespace-nowrap text-rose-900" href={"/admin/applicants/" + applicant.id + "?delete=1#delete-applicant"}>{tx(locale, "삭제", "Delete")}</Link>
                          <Link className="btn btn-secondary btn-small relative z-10 shrink-0 whitespace-nowrap" href={`/admin/applications/new?applicantId=${encodeURIComponent(applicant.id)}`}>{tx(locale, "신청 건 추가", "Add application")}</Link>
                        </div>
                      </td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 lg:hidden">
            {rows.map((applicant, index) => {
              const visa = applicant.visas[0];
              const complete = isRosterCompleteNote(applicant.rosterNote);
              return (
                <li key={applicant.id} className={`panel grid gap-2 p-3 ${complete ? "bg-emerald-50" : ""} relative isolate hover:bg-slate-50 focus-within:bg-slate-50`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-muted">{tx(locale, "순번", "No.")} {index + 1}</p>
                      <p className="font-bold">
                        {renderDetailLink(applicant)}
                      </p>
                      <p className="text-xs">{applicant.englishName || "-"}</p>
                    </div>
                    {!progress && !applicant.deletedAt && <div className="flex flex-wrap justify-end gap-1">
                      <Link className="btn btn-secondary btn-small" href={`/admin/applicants/${applicant.id}`}>
                        {tx(locale, "신청자", "Applicant")}
                      </Link>
                      <Link className="btn btn-secondary btn-small relative z-10 shrink-0 whitespace-nowrap text-rose-900" href={"/admin/applicants/" + applicant.id + "?delete=1#delete-applicant"}>{tx(locale, "삭제", "Delete")}</Link>
                      <Link className="btn btn-secondary btn-small relative z-10 shrink-0 whitespace-nowrap" href={`/admin/applications/new?applicantId=${encodeURIComponent(applicant.id)}`}>{tx(locale, "신청 건 추가", "Add application")}</Link>
                    </div>}
                  </div>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "비자", "Visa")}: </span>{visaTypeLabel(locale, visa?.visaType) || "-"}</p>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "만료일", "Expiry")}: </span>{formatRosterDate(visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null)}</p>
                  <p className="text-xs"><span className="text-muted">RP: </span>{formatRosterDate(visa?.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : null)} ~ {formatRosterDate(visa?.frroValidTo ? utcDateToIso(visa.frroValidTo) : null)}</p>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "비고", "Note")}: </span>{displayNote(applicant) || "-"}</p>
                  {progress && renderCases(applicant)}
                  <p className="text-xs text-muted">{applicant.company.publicName}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
