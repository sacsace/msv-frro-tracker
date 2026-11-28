import Link from "next/link";
import { ExpiryBadge, StatusBadge } from "@/components/badges";
import { isCustomerAction, PROGRESS_STAGES, SERVICE_TYPES, summarizeCases } from "@/lib/domain/cases";
import { formatIsoDate, formatKolkataDateTime, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import { getLocale } from "@/lib/locale";
import { partyLabel, serviceLabel, stageLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requestNow } from "@/lib/request-time";
import { requireCustomer } from "@/lib/session";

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
  const today = kolkataToday(now);
  const records = await getPrisma().application.findMany({
    where: {
      companyId: session.companyId,
      isVisibleToCustomer: true,
      isArchived: false,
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
      applicant: { select: { fullName: true } },
      visa: { select: { expiresOn: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  const summary = summarizeCases(records);
  const needle = name.toLowerCase();
  const applications = records.filter((item) => {
    if (serviceType && item.serviceType !== serviceType) return false;
    if (stage && item.stage !== stage) return false;
    if (action === "yes" && !isCustomerAction(item.status)) return false;
    if (action === "no" && isCustomerAction(item.status)) return false;
    if (needle && !item.applicant.fullName.toLowerCase().includes(needle)) return false;
    return true;
  });

  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-navy">{tx(locale, "신청 현황", "Case progress")}</h1>
      <section className="grid gap-3 sm:grid-cols-4">
        {[
          [tx(locale, "전체 신청 건", "All cases"), summary.total],
          [tx(locale, "진행 중", "In progress"), summary.inProgress],
          [tx(locale, "고객 조치 필요", "Customer action"), summary.customerAction],
          [tx(locale, "완료", "Completed"), summary.completed],
        ].map(([label, value]) => (
          <article key={String(label)} className="panel p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-3xl font-bold text-navy">{value}</p>
          </article>
        ))}
      </section>
      <form className="panel grid gap-3 p-4 md:grid-cols-4" method="get">
        <label className="field"><span>{tx(locale, "신청자 이름", "Applicant")}</span><input className="control" name="name" defaultValue={name} /></label>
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
        <button className="btn md:col-span-4" type="submit">{tx(locale, "검색", "Search")}</button>
      </form>
      {applications.length === 0 ? (
        <p className="panel p-8 text-center text-muted">{tx(locale, "표시할 신청 건이 없습니다.", "There are no cases to show.")}</p>
      ) : (
        <ul className="grid gap-3">
          {applications.map((item) => {
            const expires = item.visa?.expiresOn ? utcDateToIso(item.visa.expiresOn) : null;
            return (
              <li key={item.id} className="panel grid gap-3 p-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center">
                <div>
                  <p className="text-lg font-bold">{item.applicant.fullName}</p>
                  <p className="text-sm text-muted">{serviceLabel(locale, item.serviceType)}</p>
                </div>
                <div className="grid gap-1 text-sm">
                  <p>{stageLabel(locale, item.stage)}</p>
                  <StatusBadge locale={locale} status={item.status} />
                  <p>{item.nextAction || tx(locale, "다음 조치 없음", "No next action")}</p>
                  {item.nextActionParty ? <p>{partyLabel(locale, item.nextActionParty)}</p> : null}
                  {item.nextActionDueOn ? <p>{tx(locale, "기한", "Due")} {formatIsoDate(utcDateToIso(item.nextActionDueOn), locale)}</p> : null}
                  <ExpiryBadge locale={locale} expiresOn={expires} today={today} />
                  <p className="text-muted">{tx(locale, "최근 업데이트", "Updated")} {formatKolkataDateTime(item.updatedAt, locale)}</p>
                </div>
                <Link className="btn btn-secondary" href={`/applications/${item.id}`}>{tx(locale, "상세 보기", "View details")}</Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
