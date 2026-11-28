"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { tx, type Locale } from "@/lib/i18n";

const links = [
  ["/admin", "대시보드", "Dashboard"],
  ["/admin/companies", "회사", "Companies"],
  ["/admin/applicants", "신청자", "Applicants"],
  ["/admin/applications", "신청 건", "Applications"],
  ["/admin/notifications", "이메일", "Email"],
  ["/admin/admins", "관리자", "Admins"],
] as const;

export function AdminNav({ locale, isRoot }: { locale: Locale; isRoot: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="admin-menu" aria-label={tx(locale, "관리 메뉴", "Admin menu")}>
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
