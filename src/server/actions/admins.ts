"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { hashPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireRoot } from "@/lib/session";
import { isEmailAddress } from "@/lib/domain/recipients";
import { checked, field } from "@/lib/validation";
import { z } from "zod";

const adminAccountSchema = z.object({
  loginId: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9._-]+$/, "Invalid login ID"),
  name: z.string().trim().min(1).max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || isEmailAddress(value), "Invalid email"),
  password: z.string().min(8).max(200),
  isActive: z.boolean(),
});

async function guard(formData: FormData) {
  const locale = await getLocale();
  const session = await requireRoot();
  if (!csrfMatches(session.csrfToken, formData.get("csrf"))) {
    return {
      locale,
      session: null,
      ip: null,
      error: tx(locale, "요청을 확인할 수 없습니다. 페이지를 새로고침해 주세요.", "The request could not be verified. Refresh the page and try again."),
    };
  }
  return { locale, session, ip: clientIp(await headers()), error: null as string | null };
}

export async function createAdminAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error ?? "" };
  const parsed = adminAccountSchema.safeParse({
    loginId: field(formData, "loginId"),
    name: field(formData, "name"),
    email: field(formData, "email"),
    password: field(formData, "password"),
    isActive: checked(formData, "isActive"),
  });
  if (!parsed.success) {
    return {
      error: tx(guardResult.locale, "아이디·이름·비밀번호(8자 이상)를 확인해 주세요.", "Check the ID, name, and password (at least 8 characters)."),
    };
  }
  if (parsed.data.loginId === "root") {
    return { error: tx(guardResult.locale, "root 아이디는 예약되어 있습니다.", "The root ID is reserved.") };
  }
  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const saved = await getPrisma().adminUser.create({
      data: {
        loginId: parsed.data.loginId,
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: "ADMIN",
        isActive: parsed.data.isActive,
      },
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "ADMIN_CREATE",
      entityType: "AdminUser",
      entityId: saved.id,
      ipAddress: guardResult.ip,
      metadata: { loginId: saved.loginId },
    });
  } catch (error) {
    unstable_rethrow(error);
    return {
      error: tx(guardResult.locale, "관리자 계정을 만들지 못했습니다. 아이디 또는 이메일이 이미 있을 수 있습니다.", "Could not create the administrator. The ID or email may already exist."),
    };
  }
  revalidatePath("/admin/admins");
  redirect("/admin/admins?notice=saved");
}

export async function updateAdminAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error ?? "" };
  const adminId = field(formData, "adminId");
  const password = field(formData, "password");
  const parsed = adminAccountSchema
    .omit({ password: true })
    .extend({
      password: z.string().max(200).refine((value) => value.length === 0 || value.length >= 8),
    })
    .safeParse({
      loginId: field(formData, "loginId"),
      name: field(formData, "name"),
      email: field(formData, "email"),
      password,
      isActive: checked(formData, "isActive"),
    });
  if (!parsed.success || !adminId) {
    return {
      error: tx(guardResult.locale, "입력 내용을 확인해 주세요.", "Check the entered information."),
    };
  }
  const target = await getPrisma().adminUser.findUnique({ where: { id: adminId } });
  if (!target || target.role === "ROOT") {
    return { error: tx(guardResult.locale, "이 계정은 수정할 수 없습니다.", "This account cannot be changed.") };
  }
  if (parsed.data.loginId === "root") {
    return { error: tx(guardResult.locale, "root 아이디는 예약되어 있습니다.", "The root ID is reserved.") };
  }
  try {
    await getPrisma().adminUser.update({
      where: { id: adminId },
      data: {
        loginId: parsed.data.loginId,
        name: parsed.data.name,
        email: parsed.data.email,
        isActive: parsed.data.isActive,
        ...(parsed.data.password ? { passwordHash: await hashPassword(parsed.data.password) } : {}),
      },
    });
    if (parsed.data.password || !parsed.data.isActive) {
      await getPrisma().session.deleteMany({ where: { adminUserId: adminId } });
    }
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "ADMIN_UPDATE",
      entityType: "AdminUser",
      entityId: adminId,
      ipAddress: guardResult.ip,
      metadata: { loginId: parsed.data.loginId, passwordChanged: Boolean(parsed.data.password) },
    });
  } catch (error) {
    unstable_rethrow(error);
    return {
      error: tx(guardResult.locale, "관리자 계정을 수정하지 못했습니다.", "Could not update the administrator."),
    };
  }
  revalidatePath("/admin/admins");
  redirect("/admin/admins?notice=saved");
}
