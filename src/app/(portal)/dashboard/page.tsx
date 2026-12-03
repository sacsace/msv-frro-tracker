import Form from "next/form";
import Link from "next/link";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
import { isCompletedCase, isCustomerAction, PROGRESS_STAGES, SERVICE_TYPES, summarizeCases } from "@/lib/domain/cases";
import { formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { partyLabel, serviceLabel, stageLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireCustomer } from "@/lib/session";
import { CaseListRow } from "./case-list-row";

export const instant = false;

type Search = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [session, locale, query, now] = await Promise.all([requireCustomer(), getLocale(), searchParams, requestNow()]);
  const name = one(query.name).trim();
  const serviceType = one(query.serviceType);
  const stage = one(query.stage);
  const action = one(query.action);
  const sortOptions = [
    ["expiry-asc", tx(locale, "비자 만료일 빠른순", "Earliest visa expiry")],
    ["expiry-desc", tx(locale, "비자 만료일 늦은순", "Latest visa expiry")],
    ["updated-desc", tx(locale, "최근 업데이트순", "Recently updated")],
    ["updated-asc", tx(locale, "오래된 업데이트순", "Oldest update")],
    ["name-asc", tx(locale, "이름 오름차순", "Name ascending")],
    ["name-desc", tx(locale, "이름 내림차순", "Name descending")],
    ["stage-asc", tx(locale, "진행 단계순", "Progress stage")],
    ["stage-desc", tx(locale, "진행 단계 역순", "Reverse progress stage")],
    ["number-asc", tx(locale, "순번 오름차순", "Number ascending")],
    ["number-desc", tx(locale, "순번 내림차순", "Number descending")],
    ["service-asc", tx(locale, "업무 유형 오름차순", "Service ascending")],
    ["service-desc", tx(locale, "업무 유형 내림차순", "Service descending")],
    ["action-asc", tx(locale, "다음 조치 오름차순", "Next action ascending")],
    ["action-desc", tx(locale, "다음 조치 내림차순", "Next action descending")],
  ] as const;
  const defaultSort = "expiry-asc";
  const sort = sortOptions.find(([value]) => value === one(query.sort))?.[0] ?? defaultSort;
  const columns = [
    ["number", tx(locale, "순번", "No.")],
    ["name", tx(locale, "신청자", "Applicant")],
    ["service", tx(locale, "업무 유형", "Service")],
    ["stage", tx(locale, "진행 단계", "Stage")],
    ["expiry", tx(locale, "비자 만료", "Visa expiry")],
    ["action", tx(locale, "다음 조치", "Next action")],
    ["updated", tx(locale, "업데이트", "Updated")],
  ] as const;
  const today = kolkataToday(now);
  const records = await getPrisma().application.findMany({
    where: {
      companyId: session.companyId,
      isVisibleToCustomer: true,
      isArchived: false,
      applicant: { deletedAt: null },
    },
    select: {
      id: true,
      serviceType: true,
      stage: true,
      status: true,
      nextAction: true,
      nextActionParty: true,
      nextActionDueOn: true,
      updatedAt: true,
      applicant: { select: {
        fullName: true,
        visas: { where: { isCurrent: true }, take: 1, select: { expiresOn: true } },
      } },
      visa: { select: { expiresOn: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const summary = summarizeCases(records);
  const hasFilters = Boolean(name || serviceType || stage || action);
  const needle = name.toLowerCase();
  const numbered = records.map((item, index) => ({
    ...item,
    visa: item.visa ?? item.applicant.visas[0],
    sequence: index + 1,
  }));
  const applications = numbered.filter((item) => {
    if (serviceType && item.serviceType !== serviceType) return false;
    if (stage && item.stage !== stage) return false;
    if (action === "yes" && !isCustomerAction(item.status)) return false;
    if (action === "no" && isCustomerAction(item.status)) return false;
    if (needle && !item.applicant.fullName.toLowerCase().includes(needle)) return false;
    return true;
  }).sort((left, right) => {
    const nameOrder = left.applicant.fullName.localeCompare(right.applicant.fullName, locale);
    const newestFirst = right.updatedAt.getTime() - left.updatedAt.getTime();
    switch (sort) {
      case "updated-asc":
        return -newestFirst || nameOrder;
      case "name-asc":
        return nameOrder || newestFirst;
      case "name-desc":
        return -nameOrder || newestFirst;
      case "expiry-asc":
      case "expiry-desc": {
        const leftExpiry = left.visa?.expiresOn?.getTime();
        const rightExpiry = right.visa?.expiresOn?.getTime();
        if (leftExpiry === undefined || rightExpiry === undefined) {
          return Number(leftExpiry === undefined) - Number(rightExpiry === undefined) || newestFirst || nameOrder;
        }
        return (leftExpiry - rightExpiry) * (sort === "expiry-asc" ? 1 : -1) || newestFirst || nameOrder;
      }
      case "stage-asc":
      case "stage-desc":
        return (PROGRESS_STAGES.indexOf(left.stage) - PROGRESS_STAGES.indexOf(right.stage)) * (sort === "stage-asc" ? 1 : -1) || newestFirst || nameOrder;
      case "number-asc": return left.sequence - right.sequence;
      case "number-desc": return right.sequence - left.sequence;
      case "service-asc":
      case "service-desc":
        return serviceLabel(locale, left.serviceType).localeCompare(serviceLabel(locale, right.serviceType), locale) * (sort === "service-asc" ? 1 : -1) || nameOrder;
      case "action-asc":
      case "action-desc": {
        const actionLabel = (item: typeof left) => item.nextAction || (item.nextActionParty ? partyLabel(locale, item.nextActionParty) : item.nextActionDueOn?.toISOString() ?? "");
        return actionLabel(left).localeCompare(actionLabel(right), locale) * (sort === "action-asc" ? 1 : -1) || nameOrder;
      }
      default:
        return newestFirst || nameOrder;
    }
  });

  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-navy">{tx(locale, "신청 현황", "Case progress")}</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [tx(locale, "전체 신청 건", "All cases"), summary.total],
          [tx(locale, "진행 중", "In progress"), summary.inProgress],
          [tx(locale, "고객 조치 필요", "Customer action"), summary.customerAction],
          [tx(locale, "완료", "Completed"), summary.completed],
        ].map(([label, value]) => (
          <article key={String(label)} className="panel p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold tabular-nums text-navy sm:text-3xl">{value}</p>
          </article>
        ))}
      </section>
      <Form className="panel grid items-end gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]" action="/dashboard" scroll={false} key={JSON.stringify([name, serviceType, stage, action, sort])}>
        <label className="field"><span>{tx(locale, "신청자 이름", "Applicant")}</span><input className="control" type="search" name="name" defaultValue={name} /></label>
        <label className="field">
          <span>{tx(locale, "업무 유형", "Service")}</span>
          <select className="control" name="serviceType" defaultValue={serviceType}>
            <option value="">{tx(locale, "전체", "All")}</option>
            {SERVICE_TYPES.map((value) => <option key={value} value={value}>{serviceLabel(locale, value)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "진행 단계", "Stage")}</span>
          <select className="control" name="stage" defaultValue={stage}>
            <option value="">{tx(locale, "전체", "All")}</option>
            {PROGRESS_STAGES.map((value) => <option key={value} value={value}>{stageLabel(locale, value)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "고객 조치", "Customer action")}</span>
          <select className="control" name="action" defaultValue={action}>
            <option value="">{tx(locale, "전체", "All")}</option>
            <option value="yes">{tx(locale, "필요", "Needed")}</option>
            <option value="no">{tx(locale, "해당 없음", "Not needed")}</option>
          </select>
        </label>
        <label className="field">
          <span>{tx(locale, "정렬", "Sort by")}</span>
          <select className="control" name="sort" defaultValue={sort}>
            {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {(hasFilters || sort !== defaultSort) && <Link className="btn btn-secondary" href="/dashboard" scroll={false}>{tx(locale, "초기화", "Clear")}</Link>}
          <button className="btn" type="submit">{tx(locale, "검색", "Search")}</button>
        </div>
      </Form>
      {hasFilters && <p className="text-sm text-muted">{tx(locale, "검색 결과", "Search results")} · {applications.length}</p>}
      {applications.length === 0 ? (
        <p className="panel p-8 text-center text-muted">{tx(locale, "표시할 신청 건이 없습니다.", "There are no cases to show.")}</p>
      ) : (
        <div className="panel overflow-x-auto" role="region" aria-label={tx(locale, "신청 현황 목록", "Case progress list")} tabIndex={0}>
          <table className="data-table case-progress-table min-w-[48rem] text-sm [&_td]:px-4 [&_th]:px-4 [&_th]:py-3">
            <thead>
              <tr>
                {columns.map(([key, label]) => {
                  const asc = sort === `${key}-asc`;
                  const desc = sort === `${key}-desc`;
                  const query = new URLSearchParams({ name, serviceType, stage, action, sort: `${key}-${asc || (!desc && key === "updated") ? "desc" : "asc"}` });
                  return (
                    <th key={key} scope="col" aria-sort={asc ? "ascending" : desc ? "descending" : undefined}>
                      <Link className="inline-flex items-center gap-1 whitespace-nowrap hover:underline" href={`/dashboard?${query}`} scroll={false}>
                        {label} <span aria-hidden="true">{asc ? "↑" : desc ? "↓" : "↕"}</span>
                      </Link>
                    </th>
                  );
                })}
                <th scope="col"><span className="sr-only">{tx(locale, "상세 보기", "View details")}</span></th>
              </tr>
            </thead>
            <tbody>
              {applications.map((item) => {
                const href = "/applications/" + item.id;
                const expires = item.visa?.expiresOn ? utcDateToIso(item.visa.expiresOn) : null;
                return (
                  <CaseListRow key={item.id} href={href}>
                    <td className="tabular-nums text-muted">{item.sequence}</td>
                    <td className="font-semibold text-navy">{item.applicant.fullName}</td>
                    <td>{serviceLabel(locale, item.serviceType)}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{stageLabel(locale, item.stage)}</span>
                        {(!isCompletedCase(item) || item.status !== "ON_TRACK") && <StatusBadge locale={locale} status={item.status} />}
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {expires && <time dateTime={expires}>{formatIsoDate(expires, locale)}</time>}
                        <ExpiryBadge locale={locale} expiresOn={expires} today={today} />
                      </div>
                    </td>
                    <td className="max-w-xs break-words">
                      {item.nextAction || item.nextActionParty || item.nextActionDueOn ? (
                        <>
                          {item.nextAction && <p>{item.nextAction}</p>}
                          {item.nextActionParty && <p className="text-muted">{partyLabel(locale, item.nextActionParty)}</p>}
                          {item.nextActionDueOn && <p className="text-muted">{tx(locale, "기한", "Due")} {formatIsoDate(utcDateToIso(item.nextActionDueOn), locale)}</p>}
                        </>
                      ) : <span className="text-muted">—</span>}
                    </td>
                    <td className="text-xs text-muted"><time dateTime={item.updatedAt.toISOString()}>{formatKolkataDateTime(item.updatedAt, locale)}</time></td>
                    <td className="whitespace-nowrap text-right">
                      <Link className="btn btn-secondary btn-small" href={href}>{tx(locale, "상세 보기", "View details")}</Link>
                    </td>
                  </CaseListRow>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
