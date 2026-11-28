"use server";

import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { loginBlocked, LOGIN_WINDOW_MS } from "@/lib/domain/rate-limit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { verifyPasswordOrDummy } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import {
  createAdminSession,
  createCustomerSession,
  csrfMatches,
  destroyAdminSession,
  destroyCustomerSession,
  requireAdmin,
  requireCustomer,
} from "@/lib/session";

function genericLoginError(locale: Awaited<ReturnType<typeof getLocale>>, locked: boolean): string {
  return locked
    ? tx(locale, "시도 횟수가 많아 잠시 후 다시 시도해 주세요.", "Too many attempts. Please wait and try again.")
    : tx(locale, "회사 또는 비밀번호가 올바르지 않습니다.", "The company or password is not correct.");
}

async function recentAttempts(scope: string, subject: string, ipAddress: string) {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS);
  return getPrisma().loginAttempt.findMany({
    where: {
      scope,
      success: false,
      createdAt: { gte: since },
      OR: [{ subject, ipAddress }, { ipAddress }],
    },
    select: { subject: true, ipAddress: true, createdAt: true },
  });
}

export async function customerLogin(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = await getLocale();
  const companyId = String(formData.get("companyId") ?? "");
  const password = String(formData.get("password") ?? "");
  const headerStore = await headers();
  const ipAddress = clientIp(headerStore);
  const subject = companyId || "unknown";
  try {
    const attempts = await recentAttempts("customer", subject, ipAddress);
    const decision = loginBlocked({
      subject,
      ipAddress,
      nowMs: Date.now(),
      attempts: attempts.map((attempt) => ({ ...attempt, createdAtMs: attempt.createdAt.getTime() })),
    });
    if (decision.blocked) return { error: genericLoginError(locale, true) };

    const company = companyId
      ? await getPrisma().company.findUnique({
          where: { id: companyId },
          select: { id: true, passwordHash: true, isActive: true },
        })
      : null;
    const valid = await verifyPasswordOrDummy(
      password,
      company?.isActive ? company.passwordHash : null,
    );
    if (!company || !company.isActive || !valid) {
      await getPrisma().loginAttempt.create({
        data: { scope: "customer", subject, ipAddress, success: false },
      });
      return { error: genericLoginError(locale, false) };
    }
    await createCustomerSession(company.id);
    await writeAudit({
      action: "CUSTOMER_LOGIN",
      entityType: "Company",
      entityId: company.id,
    });
  } catch (error) {
    unstable_rethrow(error);
    return {
      error: tx(
        locale,
        "로그인 처리를 완료하지 못했습니다. 설정을 확인해 주세요.",
        "Sign-in could not be completed. Check the service configuration.",
      ),
    };
  }
  redirect("/dashboard");
}

export async function adminLogin(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = await getLocale();
  const loginId = String(formData.get("loginId") ?? formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const headerStore = await headers();
  const ipAddress = clientIp(headerStore);
  const subject = loginId || "unknown";
  try {
    const attempts = await recentAttempts("admin", subject, ipAddress);
    const decision = loginBlocked({
      subject,
      ipAddress,
      nowMs: Date.now(),
      attempts: attempts.map((attempt) => ({ ...attempt, createdAtMs: attempt.createdAt.getTime() })),
    });
    if (decision.blocked) return { error: genericLoginError(locale, true) };
    const admin = loginId
      ? await getPrisma().adminUser.findFirst({
          where: {
            OR: [{ loginId }, { email: loginId }],
          },
        })
      : null;
    const valid = await verifyPasswordOrDummy(password, admin?.isActive ? admin.passwordHash : null);
    if (!admin || !admin.isActive || !valid) {
      await getPrisma().loginAttempt.create({
        data: { scope: "admin", subject, ipAddress, success: false },
      });
      return {
        error: tx(locale, "아이디 또는 비밀번호가 올바르지 않습니다.", "The ID or password is not correct."),
      };
    }
    await createAdminSession(admin.id);
    await writeAudit({
      adminUserId: admin.id,
      action: "ADMIN_LOGIN",
      entityType: "AdminUser",
      entityId: admin.id,
      ipAddress,
    });
  } catch (error) {
    unstable_rethrow(error);
    return {
      error: tx(locale, "로그인 처리를 완료하지 못했습니다.", "Sign-in could not be completed."),
    };
  }
  redirect("/admin");
}

export async function customerLogout(formData: FormData): Promise<void> {
  const session = await requireCustomer();
  if (!csrfMatches(session.csrfToken, formData.get("csrf"))) redirect("/");
  await destroyCustomerSession();
  redirect("/");
}

export async function adminLogout(formData: FormData): Promise<void> {
  const session = await requireAdmin();
  if (!csrfMatches(session.csrfToken, formData.get("csrf"))) redirect("/admin/login");
  await destroyAdminSession();
  redirect("/admin/login");
}
