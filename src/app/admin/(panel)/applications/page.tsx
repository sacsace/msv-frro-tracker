import Link from "next/link";
import { AdditionalDocumentUpload } from "@/components/additional-document-upload";
import { Notice, PageHeader } from "@/components/chrome";
import { StatusQuickUpdate } from "@/components/status-quick-update";
import { CASE_STATUSES, PROGRESS_STAGES } from "@/lib/domain/cases";
import { utcDateToIso } from "@/lib/domain/dates";
import { formatRosterDate } from "@/lib/domain/roster";
import { getLocale } from "@/lib/locale";
import { serviceLabel, stageLabel, statusLabel, tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export const instant = false;

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, query, session] = await Promise.all([getLocale(), searchParams, requireAdmin()]);
  const companyId = one(query.companyId);
  const ownerId = one(query.ownerId);
  const status = one(query.status);
  const stage = one(query.stage);
  const archived = one(query.archived) === "yes";
  const params = new URLSearchParams();
  if (companyId) params.set("companyId", companyId);
  if (ownerId) params.set("ownerId", ownerId);
  if (status) params.set("status", status);
  if (stage) params.set("stage", stage);
  if (archived) params.set("archived", "yes");
  const returnTo = `/admin/applications${params.toString() ? `?${params.toString()}` : ""}`;
  const [items, companies, owners] = await Promise.all([
    getPrisma().application.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        ...(ownerId ? { msvOwnerId: ownerId } : {}),
        ...(status ? { status: status as (typeof CASE_STATUSES)[number] } : {}),
        ...(stage ? { stage: stage as (typeof PROGRESS_STAGES)[number] } : {}),
        isArchived: archived,
        company: { deletedAt: null },
        ...(!archived ? { applicant: { deletedAt: null } } : {}),
      },
      include: {
        company: true,
        applicant: true,
        msvOwner: true,
        visa: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
    getPrisma().company.findMany({ where: { deletedAt: null }, orderBy: { publicName: "asc" }, select: { id: true, publicName: true } }),
    getPrisma().adminUser.findMany({ where: { isActive: true, role: "ADMIN" }, select: { id: true, name: true } }),
  ]);
  return (
    <div className="grid gap-3">
      <PageHeader
        locale={locale}
        eyebrow={tx(locale, "MSV 관리", "MSV admin")}
        title={tx(locale, "신청 건", "Applications")}
        action={<Link className="btn" href="/admin/applications/new">{tx(locale, "신청 건 등록", "Add application")}</Link>}
      />
      <Notice locale={locale} code={one(query.notice)} />
      <form className="panel grid gap-2 p-3 md:grid-cols-5" method="get">
        <select className="control" name="companyId" defaultValue={companyId} aria-label={tx(locale, "회사", "Company")}>
          <option value="">{tx(locale, "모든 회사", "All companies")}</option>
          {companies.map((company) => <option key={company.id} value={company.id}>{company.publicName}</option>)}
        </select>
        <select className="control" name="ownerId" defaultValue={ownerId} aria-label={tx(locale, "담당자", "Officer")}>
          <option value="">{tx(locale, "모든 담당자", "All officers")}</option>
          {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
        <select className="control" name="status" defaultValue={status} aria-label={tx(locale, "상태", "Status")}>
          <option value="">{tx(locale, "모든 상태", "All statuses")}</option>
          {CASE_STATUSES.map((value) => <option key={value} value={value}>{statusLabel(locale, value)}</option>)}
        </select>
        <select className="control" name="stage" defaultValue={stage} aria-label={tx(locale, "단계", "Stage")}>
          <option value="">{tx(locale, "모든 단계", "All stages")}</option>
          {PROGRESS_STAGES.map((value) => <option key={value} value={value}>{stageLabel(locale, value)}</option>)}
        </select>
        <select className="control" name="archived" defaultValue={archived ? "yes" : ""} aria-label={tx(locale, "보관", "Archive")}>
          <option value="">{tx(locale, "보관 제외", "Hide archived")}</option>
          <option value="yes">{tx(locale, "보관만", "Archived only")}</option>
        </select>
        <button className="btn md:col-span-5" type="submit">{tx(locale, "필터", "Filter")}</button>
      </form>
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
              <th>{tx(locale, "업무", "Service")}</th>
              <th>{tx(locale, "진행 상태", "Progress")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="bg-white">
                <td className="font-semibold tabular-nums">{item.applicant.listNo || "-"}</td>
                <td className="font-semibold">{item.applicant.fullName}</td>
                <td>{item.applicant.englishName || "-"}</td>
                <td>{item.visa?.visaType || "-"}</td>
                <td className="tabular-nums">{formatRosterDate(item.visa?.expiresOn ? utcDateToIso(item.visa.expiresOn) : null)}</td>
                <td className="tabular-nums">{formatRosterDate(item.visa?.frroValidFrom ? utcDateToIso(item.visa.frroValidFrom) : null)}</td>
                <td className="tabular-nums">{formatRosterDate(item.visa?.frroValidTo ? utcDateToIso(item.visa.frroValidTo) : null)}</td>
                <td>{item.applicant.rosterNote || "-"}</td>
                <td className="text-muted">{serviceLabel(locale, item.serviceType)}</td>
                <td>
                  <div className="grid gap-2">
                    <StatusQuickUpdate
                      locale={locale}
                      csrfToken={session.csrfToken}
                      applicationId={item.id}
                      stage={item.stage}
                      status={item.status}
                      returnTo={returnTo}
                    />
                    <AdditionalDocumentUpload
                      locale={locale}
                      csrfToken={session.csrfToken}
                      applicationId={item.id}
                      returnTo={returnTo}
                    />
                  </div>
                </td>
                <td className="text-right">
                  <Link className="btn btn-secondary btn-small" href={`/admin/applications/${item.id}`}>{tx(locale, "상세", "Details")}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-2 lg:hidden">
        {items.map((item) => (
          <li key={item.id} className="panel grid gap-2 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted">No. {item.applicant.listNo || "-"}</p>
                <p className="font-bold">{item.applicant.fullName}</p>
                <p className="text-xs">{item.applicant.englishName || "-"}</p>
              </div>
              <Link className="btn btn-secondary btn-small" href={`/admin/applications/${item.id}`}>{tx(locale, "상세", "Details")}</Link>
            </div>
            <p className="text-xs">{item.company.publicName} · {serviceLabel(locale, item.serviceType)}</p>
            <p className="text-xs">{item.visa?.visaType || "-"} · {formatRosterDate(item.visa?.expiresOn ? utcDateToIso(item.visa.expiresOn) : null)}</p>
            <p className="text-xs">FRRO {formatRosterDate(item.visa?.frroValidFrom ? utcDateToIso(item.visa.frroValidFrom) : null)} ~ {formatRosterDate(item.visa?.frroValidTo ? utcDateToIso(item.visa.frroValidTo) : null)}</p>
            <p className="text-xs">{item.applicant.rosterNote || "-"}</p>
            <div className="grid gap-2">
              <StatusQuickUpdate
                locale={locale}
                csrfToken={session.csrfToken}
                applicationId={item.id}
                stage={item.stage}
                status={item.status}
                returnTo={returnTo}
              />
              <AdditionalDocumentUpload
                locale={locale}
                csrfToken={session.csrfToken}
                applicationId={item.id}
                returnTo={returnTo}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
