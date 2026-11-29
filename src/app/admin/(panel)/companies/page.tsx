import Form from "next/form";
import Link from "next/link";
import { Notice, PageHeader } from "@/components/chrome";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";

export const instant = false;

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; direction?: string; notice?: string }> }) {
  const [locale, query] = await Promise.all([getLocale(), searchParams]);
  const companies = await getPrisma().company.findMany({
    where: { deletedAt: null },
    include: { _count: { select: { applicants: { where: { deletedAt: null } }, applications: { where: { applicant: { deletedAt: null } } } } } },
    orderBy: { publicName: "asc" },
  });
  const search = typeof query.q === "string" ? query.q.trim() : "";
  const needle = search.normalize("NFKC").toLowerCase();
  const numbered = companies.sort((a, b) => a.publicName.localeCompare(b.publicName, locale)).map((company, index) => ({ ...company, number: index + 1 }));
  type CompanyRow = (typeof numbered)[number];
  const columns: { key: string; label: string; compare: (left: CompanyRow, right: CompanyRow) => number }[] = [
    { key: "name", label: tx(locale, "회사명", "Company name"), compare: (a, b) => a.publicName.localeCompare(b.publicName, locale) },
    { key: "access", label: tx(locale, "접속", "Access"), compare: (a, b) => Number(a.isActive) - Number(b.isActive) },
    { key: "notices", label: tx(locale, "이메일 알림", "Email notices"), compare: (a, b) => Number(a.notificationsEnabled) - Number(b.notificationsEnabled) },
    { key: "language", label: tx(locale, "알림 언어", "Notice language"), compare: (a, b) => a.notificationLocale.localeCompare(b.notificationLocale) },
    { key: "applicants", label: tx(locale, "신청자", "Applicants"), compare: (a, b) => a._count.applicants - b._count.applicants },
    { key: "cases", label: tx(locale, "신청 건", "Cases"), compare: (a, b) => a._count.applications - b._count.applications },
  ];
  const sort = columns.find((column) => column.key === query.sort) ?? columns[0];
  const direction = query.direction === "desc" ? "desc" : "asc";
  const multiplier = direction === "asc" ? 1 : -1;
  const rows = numbered.filter((company) => company.publicName.normalize("NFKC").toLowerCase().includes(needle))
    .sort((a, b) => multiplier * sort.compare(a, b) || a.number - b.number);
  const listHref = (key: string, order: string, term: string) => {
    const params = new URLSearchParams({ sort: key, direction: order });
    if (term) params.set("q", term);
    return "/admin/companies?" + params.toString();
  };

  return (
    <div className="grid gap-4">
      <PageHeader locale={locale} eyebrow={tx(locale, "MSV 관리", "MSV admin")} title={tx(locale, "회사 관리", "Company management")} action={<Link className="btn" href="/admin/companies/new">{tx(locale, "회사 등록", "Add company")}</Link>} />
      <Notice locale={locale} code={query.notice} />
      <Form action="/admin/companies" scroll={false} key={JSON.stringify([search, sort.key, direction])} className="panel flex flex-wrap items-end gap-2 p-3">
        <input type="hidden" name="sort" value={sort.key} />
        <input type="hidden" name="direction" value={direction} />
        <label className="field min-w-0 flex-1 sm:max-w-sm">
          <span>{tx(locale, "회사명 검색", "Search company name")}</span>
          <input name="q" type="search" className="control" defaultValue={search} suppressHydrationWarning />
        </label>
        <button className="btn" type="submit">{tx(locale, "검색", "Search")}</button>
        {search && <Link className="btn btn-secondary" href={listHref(sort.key, direction, "")} scroll={false}>{tx(locale, "초기화", "Clear")}</Link>}
      </Form>
      <p className="text-sm text-muted">
        {tx(locale, "전체 회사", "Total companies")} · {companies.length}
        {search && <>{" / "}{tx(locale, "검색 결과", "Search results")} · {rows.length}</>}
      </p>
      {rows.length === 0 ? (
        <p className="panel p-6 text-center text-sm text-muted">{search ? tx(locale, "검색에 맞는 회사가 없습니다.", "No companies match your search.") : tx(locale, "등록된 회사가 없습니다.", "No companies yet.")}</p>
      ) : (
        <div className="panel overflow-x-auto" role="region" aria-label={tx(locale, "회사 목록", "Company list")} tabIndex={0}>
          <table className="data-table company-table text-sm">
            <thead>
              <tr>
                <th scope="col">{tx(locale, "순번", "No.")}</th>
                {columns.map((column) => {
                  const current = column.key === sort.key;
                  const order = current && direction === "asc" ? "desc" : "asc";
                  return (
                    <th key={column.key} scope="col" className={column.key === "name" ? "company-name-column" : undefined} aria-sort={current ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                      <Link className="inline-flex items-center gap-1.5 hover:text-navy hover:underline" href={listHref(column.key, order, search)} scroll={false}>
                        {column.label}
                        <span aria-hidden="true">{current ? (direction === "asc" ? "↑" : "↓") : "↕"}</span>
                      </Link>
                    </th>
                  );
                })}
                <th scope="col" className="company-actions-column">{tx(locale, "관리", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((company) => {
                const detailPath = "/admin/companies/" + company.id;
                const context = new URLSearchParams({ returnTo: listHref(sort.key, direction, search) });
                const href = detailPath + "?" + context.toString();
                const editLabel = tx(locale, "수정", "Edit");
                const deleteLabel = tx(locale, "삭제", "Delete");
                return (
                  <tr key={company.id} className="hover:bg-canvas">
                    <td className="tabular-nums text-muted">{company.number}</td>
                    <td className="font-semibold text-navy"><Link className="hover:underline" href={href}>{company.publicName}</Link></td>
                    <td><span className={company.isActive ? "badge badge-green" : "badge badge-slate"}>{company.isActive ? tx(locale, "가능", "Enabled") : tx(locale, "중지", "Disabled")}</span></td>
                    <td><span className={company.notificationsEnabled ? "badge badge-blue" : "badge badge-slate"}>{company.notificationsEnabled ? tx(locale, "사용", "On") : tx(locale, "중지", "Off")}</span></td>
                    <td className="whitespace-nowrap">{company.notificationLocale === "ko" ? "한국어" : "English"}</td>
                    <td className="tabular-nums">{company._count.applicants}</td>
                    <td className="tabular-nums">{company._count.applications}</td>
                    <td className="company-actions-column">
                      <div className="company-actions">
                        <Link className="btn btn-secondary company-action" href={href} aria-label={company.publicName + " · " + editLabel} title={editLabel}>
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" />
                          </svg>
                          <span>{editLabel}</span>
                        </Link>
                        <Link className="btn btn-secondary company-action company-action-delete" href={href + "&delete=1#delete-company"} aria-label={company.publicName + " · " + deleteLabel} title={deleteLabel}>
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6m4-6v6" />
                          </svg>
                          <span>{deleteLabel}</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
