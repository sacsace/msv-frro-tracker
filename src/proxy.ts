import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const customerRoutes = pathname.startsWith("/dashboard") || pathname.startsWith("/applications");
  if (customerRoutes && !request.cookies.get("msv_customer")?.value) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !request.cookies.get("msv_admin")?.value) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/applications/:path*", "/admin/:path*"],
};
