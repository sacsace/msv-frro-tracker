import Link from "next/link";
import { CustomerLoginForm } from "@/components/customer-login-form";
import { LocaleSwitch, SiteFooter } from "@/components/chrome";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/session";
import { redirect } from "next/navigation";

export const instant = false;

export default async function HomePage() {
  const locale = await getLocale();
  const session = await getCustomerSession().catch(() => null);
  if (session) redirect("/dashboard");

  let companies: { id: string; publicName: string }[] = [];
  let unavailable = false;
  try {
    companies = await getPrisma().company.findMany({
      where: { isActive: true },
      select: { id: true, publicName: true },
      orderBy: { publicName: "asc" },
    });
  } catch (error) {
    unavailable = true;
    const message = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]") : "unknown";
    console.error(`Company list failed: ${message}`);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-blue">{tx(locale, "MSV 고객용 서비스", "MSV client service")}</p>
          <h1 className="text-3xl font-bold text-navy">MSV FRRO Tracker</h1>
        </div>
        <LocaleSwitch locale={locale} />
      </div>
      <section className="panel grid gap-5 p-6">
        <p className="text-sm leading-6 text-muted">
          {tx(
            locale,
            "회사명을 선택하고 회사에 지정된 비밀번호를 입력하면 공개된 신청 현황을 확인할 수 있습니다.",
            "Choose your company and enter the password assigned to it to view published case progress.",
          )}
        </p>
        {unavailable ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">
            {tx(locale, "서비스 설정 또는 데이터베이스 연결을 확인해 주세요.", "Check the service configuration or database connection.")}
          </p>
        ) : (
          <CustomerLoginForm locale={locale} companies={companies} />
        )}
        <p className="text-sm text-muted">
          <Link className="font-semibold text-blue" href="/admin/login">
            {tx(locale, "관리자 로그인", "Administrator sign-in")}
          </Link>
        </p>
      </section>
      <SiteFooter locale={locale} />
    </main>
  );
}
