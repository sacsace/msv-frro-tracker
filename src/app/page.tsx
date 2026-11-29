import Link from "next/link";
import { CustomerLoginForm } from "@/components/customer-login-form";
import { LoginLayout } from "@/components/login-layout";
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
    <LoginLayout locale={locale}>
      <h1 className="login-title">{tx(locale, "고객 로그인", "Client sign-in")}</h1>
      <p className="login-lead">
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
      <p className="login-alt">
        <Link href="/admin/login">
          {tx(locale, "관리자 로그인", "Administrator sign-in")}
        </Link>
      </p>
    </LoginLayout>
  );
}
