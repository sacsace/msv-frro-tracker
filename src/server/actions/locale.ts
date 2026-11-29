"use server";

import { cookies } from "next/headers";
import { localeSchema } from "@/lib/validation";

export async function setLocale(formData: FormData): Promise<void> {
  const parsed = localeSchema.safeParse(formData.get("locale"));
  const locale = parsed.success ? parsed.data : "ko";
  const jar = await cookies();
  jar.set("msv_locale", locale, {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}
