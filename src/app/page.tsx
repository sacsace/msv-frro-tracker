import Link from "next/link";
import { CustomerLoginForm } from "@/components/customer-login-form";
import { LoginLayout } from "@/components/login-layout";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/session";
import { redirect } from "next/navigation";

export const instant = false;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const [locale, query] = await Promise.all([getLocale(), searchParams]);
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
    <LoginLayout locale={locale}>
      <h1 className="login-title">{tx(locale, "고객 로그인", "Client sign-in")}</h1>
      <p className="login-lead">
        {tx(
          locale,
          "회사명을 검색해 선택한 뒤 공용 비밀번호를 입력하세요.",
          "Search for your company, select it, and enter its shared password.",
        )}
      </p>
      {query.password === "changed" && (
        <p role="status" className="text-sm">{tx(locale, "비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.", "Password changed. Sign in with your new password.")}</p>
      )}
      {unavailable ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">
          {tx(locale, "서비스 설정 또는 데이터베이스 연결을 확인해 주세요.", "Check the service configuration or database connection.")}
        </p>
      ) : (
        <CustomerLoginForm locale={locale} companies={companies} />
      )}
      <p className="login-alt">
        <Link href="/admin/login">
          {tx(locale, "관리자 로그인", "Administrator sign-in")}
        </Link>
      </p>
    </LoginLayout>
  );
}
