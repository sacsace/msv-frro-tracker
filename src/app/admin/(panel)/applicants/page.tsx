import Link from "next/link";
import { CompanyFilter } from "@/components/company-filter";
import { AdditionalDocumentUpload } from "@/components/additional-document-upload";
import { Notice, PageHeader } from "@/components/chrome";
import { StatusQuickUpdate } from "@/components/status-quick-update";
import { utcDateToIso } from "@/lib/domain/dates";
import { compareListNo, formatRosterDate, isRosterCompleteNote, matchesRosterSearch } from "@/lib/domain/roster";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export const instant = false;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ApplicantsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, query, session] = await Promise.all([getLocale(), searchParams, requireAdmin()]);
  const companyId = one(query.companyId);
  const name = one(query.name).trim();
  const returnTo = `/admin/applicants${companyId || name ? `?${new URLSearchParams({
    ...(companyId ? { companyId } : {}),
    ...(name ? { name } : {}),
  }).toString()}` : ""}`;
  const [companies, applicants] = await Promise.all([
    getPrisma().company.findMany({ where: { deletedAt: null }, orderBy: { publicName: "asc" }, select: { id: true, publicName: true } }),
    getPrisma().applicant.findMany({
      where: { deletedAt: null, company: { deletedAt: null }, ...(companyId ? { companyId } : {}) },
      include: {
        company: { select: { publicName: true } },
        visas: { where: { isCurrent: true }, take: 1 },
        applications: {
          where: { isArchived: false },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { id: true, stage: true, status: true },
        },
      },
    }),
  ]);
  const rows = applicants
    .filter((applicant) => matchesRosterSearch(applicant, name))
    .sort((left, right) => {
      const byCompany = left.company.publicName.localeCompare(right.company.publicName, "ko");
      if (byCompany !== 0) return byCompany;
      const byList = compareListNo(left.listNo, right.listNo);
      if (byList !== 0) return byList;
      return left.fullName.localeCompare(right.fullName, "ko");
    });

  return (
    <div className="grid gap-3">
      <PageHeader
        locale={locale}
        eyebrow={tx(locale, "MSV 관리", "MSV admin")}
        title={tx(locale, "신청자", "Applicants")}
        action={<Link className="btn" href="/admin/applicants/new">{tx(locale, "신청자 등록", "Add applicant")}</Link>}
      />
      <Notice locale={locale} code={one(query.notice)} />
      <form className="panel grid gap-2 p-3 md:grid-cols-[1fr_1fr_auto]" method="get">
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
          <span>{tx(locale, "이름·회사명·번호 검색", "Search name, company, or No.")}</span>
          <input className="control" type="search" name="name" defaultValue={name} suppressHydrationWarning />
        </label>
        <div className="flex items-end gap-2">
          {(companyId || name) && <Link className="btn btn-secondary shrink-0" href="/admin/applicants">{tx(locale, "초기화", "Clear")}</Link>}
          <button className="btn w-full" type="submit">{tx(locale, "검색", "Search")}</button>
        </div>
      </form>
      {(companyId || name) && <p className="text-sm text-muted">{tx(locale, `검색 결과 ${rows.length}명`, `${rows.length} matching applicants`)}</p>}
      {rows.length === 0 ? (
        <p className="panel p-6 text-center text-muted">{tx(locale, "표시할 신청자가 없습니다.", "There are no applicants to show.")}</p>
      ) : (
        <>
          <div className="panel hidden overflow-x-auto lg:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>{tx(locale, "이름 (한글)", "Name (Korean)")}</th>
                  <th>{tx(locale, "이름 (영문)", "Name (English)")}</th>
                  <th>{tx(locale, "비자 종류", "Visa Type")}</th>
                  <th>{tx(locale, "비자 만료일", "Visa Expiry Date")}</th>
                  <th>{tx(locale, "FRRO(RP) 시작", "FRRO (RP) Valid From")}</th>
                  <th>{tx(locale, "FRRO(RP) 종료", "FRRO (RP) Valid To")}</th>
                  <th>{tx(locale, "비고", "Note")}</th>
                  <th>{tx(locale, "진행 상태", "Progress")}</th>
                  <th>{tx(locale, "회사", "Company")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((applicant) => {
                  const visa = applicant.visas[0];
                  const application = applicant.applications[0];
                  const complete = isRosterCompleteNote(applicant.rosterNote);
                  return (
                    <tr key={applicant.id} className={complete ? "bg-emerald-50" : "bg-white"}>
                      <td className="font-semibold tabular-nums">{applicant.listNo || "-"}</td>
                      <td className="font-semibold">{applicant.fullName}</td>
                      <td>{applicant.englishName || "-"}</td>
                      <td>{visa?.visaType || "-"}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null)}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : null)}</td>
                      <td className="tabular-nums">{formatRosterDate(visa?.frroValidTo ? utcDateToIso(visa.frroValidTo) : null)}</td>
                      <td>{applicant.rosterNote || "-"}</td>
                      <td>
                        {application ? (
                          <div className="grid gap-2">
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
                        ) : (
                          <span className="text-muted">{tx(locale, "신청 건 없음", "No case")}</span>
                        )}
                      </td>
                      <td className="text-muted">{applicant.company.publicName}</td>
                      <td className="text-right">
                        <div className="grid gap-1 justify-items-end">
                          <Link className="btn btn-secondary btn-small" href={`/admin/applicants/${applicant.id}`}>
                            {tx(locale, "신청자", "Applicant")}
                          </Link>
                          <Link className="btn btn-secondary btn-small text-rose-900" href={"/admin/applicants/" + applicant.id + "?delete=1#delete-applicant"}>{tx(locale, "삭제", "Delete")}</Link>
                          {application ? (
                            <Link className="btn btn-small" href={`/admin/applications/${application.id}`}>
                              {tx(locale, "신청 건", "Case")}
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 lg:hidden">
            {rows.map((applicant) => {
              const visa = applicant.visas[0];
              const application = applicant.applications[0];
              const complete = isRosterCompleteNote(applicant.rosterNote);
              return (
                <li key={applicant.id} className={`panel grid gap-2 p-3 ${complete ? "bg-emerald-50" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-muted">No. {applicant.listNo || "-"}</p>
                      <p className="font-bold">{applicant.fullName}</p>
                      <p className="text-xs">{applicant.englishName || "-"}</p>
                    </div>
                    <Link className="btn btn-secondary btn-small" href={`/admin/applicants/${applicant.id}`}>
                      {tx(locale, "신청자", "Applicant")}
                    </Link>
                    <Link className="btn btn-secondary btn-small text-rose-900" href={"/admin/applicants/" + applicant.id + "?delete=1#delete-applicant"}>{tx(locale, "삭제", "Delete")}</Link>
                  </div>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "비자", "Visa")}: </span>{visa?.visaType || "-"}</p>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "만료일", "Expiry")}: </span>{formatRosterDate(visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null)}</p>
                  <p className="text-xs"><span className="text-muted">FRRO: </span>{formatRosterDate(visa?.frroValidFrom ? utcDateToIso(visa.frroValidFrom) : null)} ~ {formatRosterDate(visa?.frroValidTo ? utcDateToIso(visa.frroValidTo) : null)}</p>
                  <p className="text-xs"><span className="text-muted">{tx(locale, "비고", "Note")}: </span>{applicant.rosterNote || "-"}</p>
                  {application ? (
                    <div className="grid gap-2">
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
                  ) : null}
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
