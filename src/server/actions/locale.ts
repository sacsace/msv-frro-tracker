"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { localeSchema } from "@/lib/validation";

export async function setLocale(formData: FormData): Promise<void> {
  const parsed = localeSchema.safeParse(formData.get("locale"));
  const locale = parsed.success ? parsed.data : "ko";
  const { cookies } = await import("next/headers");
  const jar = await cookies();
  jar.set("msv_locale", locale, {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  const headerStore = await headers();
  const referer = headerStore.get("referer");
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  let nextPath = "/";
  if (referer && host) {
    try {
      const url = new URL(referer);
      if (url.host === host) nextPath = `${url.pathname}${url.search}`;
    } catch {
      nextPath = "/";
    }
  }
  redirect(nextPath);
}
