"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { companyListReturnTo } from "@/lib/domain/company-navigation";
import { tx, type Locale } from "@/lib/i18n";

const links = [
  ["/admin", "대시보드", "Dashboard"],
  ["/admin/companies", "회사 관리", "Company management"],
  ["/admin/applicants", "신청자 관리", "Applicant management"],
  ["/admin/applications", "FRRO 진행 상황", "FRRO progress"],
  ["/admin/notifications", "시스템 설정", "System settings"],
  ["/admin/admins", "관리자", "Admins"],
] as const;

export function AdminNav({ locale, isRoot }: { locale: Locale; isRoot: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const section = links.find(([href]) => href !== "/admin" && pathname.startsWith(href + "/"))?.[0];
  return (
    <nav className="admin-menu" aria-label={tx(locale, "관리 메뉴", "Admin menu")}>
      {section && (
        <button type="button" className="admin-menu-link gap-1.5" onClick={() => {
          const destination = section === "/admin/companies"
            ? companyListReturnTo(new URLSearchParams(window.location.search).get("returnTo"))
            : section;
          router.replace(destination);
        }}>
          <span aria-hidden="true">←</span> {tx(locale, "뒤로", "Back")}
        </button>
      )}
      {links
        .filter(([href]) => isRoot || href !== "/admin/admins")
        .map(([href, ko, en]) => {
          const active = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} className={`admin-menu-link${active ? " is-active" : ""}`} href={href}>
              {tx(locale, ko, en)}
            </Link>
          );
        })}
    </nav>
  );
}
