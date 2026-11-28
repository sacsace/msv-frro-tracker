import Link from "next/link";
import { Notice, PageHeader } from "@/components/chrome";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";

export const instant = false;

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [locale, query] = await Promise.all([getLocale(), searchParams]);
  const companies = await getPrisma().company.findMany({
    include: { _count: { select: { applicants: true, applications: true } } },
    orderBy: { publicName: "asc" },
  });
  return (
    <div className="grid gap-4">
      <PageHeader locale={locale} title={tx(locale, "회사", "Companies")} action={<Link className="btn" href="/admin/companies/new">{tx(locale, "회사 등록", "Add company")}</Link>} />
      <Notice locale={locale} code={query.notice} />
      <ul className="grid gap-3">
        {companies.map((company) => (
          <li key={company.id} className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-bold">{company.publicName}</p>
              <p className="text-sm text-muted">
                {company.isActive ? tx(locale, "접속 가능", "Access enabled") : tx(locale, "접속 중지", "Access disabled")}
                {" · "}
                {tx(locale, "알림", "Notices")} {company.notificationsEnabled ? tx(locale, "사용", "On") : tx(locale, "중지", "Off")}
                {" · "}
                {company.notificationLocale.toUpperCase()}
                {" · "}
                {company._count.applicants} / {company._count.applications}
              </p>
            </div>
            <Link className="btn btn-secondary btn-small" href={`/admin/companies/${company.id}`}>{tx(locale, "수정", "Edit")}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
