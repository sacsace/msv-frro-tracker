"use server";

import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { loginBlocked, LOGIN_WINDOW_MS } from "@/lib/domain/rate-limit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { hashPassword, verifyPassword, verifyPasswordOrDummy } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { companyCreateSchema, field } from "@/lib/validation";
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
    await createCustomerSession(company.id, company.passwordHash);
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
      scope: "admin",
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

export async function changeCustomerPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const [locale, session, headerStore] = await Promise.all([getLocale(), requireCustomer(), headers()]);
  if (!csrfMatches(session.csrfToken, formData.get("csrf"))) {
    return { error: tx(locale, "페이지를 새로고침하고 다시 시도해 주세요.", "Refresh the page and try again.") };
  }

  const current = field(formData, "currentPassword");
  const next = field(formData, "newPassword");
  if (!companyCreateSchema.shape.password.safeParse(next).success) {
    return { error: tx(locale, "새 비밀번호는 8~200자로 입력해 주세요.", "Use 8–200 characters for the new password.") };
  }
  if (next !== field(formData, "confirmPassword")) {
    return { error: tx(locale, "새 비밀번호가 서로 일치하지 않습니다.", "The new passwords do not match.") };
  }
  if (current === next) {
    return { error: tx(locale, "현재 비밀번호와 다른 비밀번호를 입력해 주세요.", "Choose a password different from your current password.") };
  }

  const companyId = session.companyId;
  const ipAddress = clientIp(headerStore);
  const scope = "customer-password-change";
  const prisma = getPrisma();
  try {
    const attempts = await recentAttempts(scope, companyId, ipAddress);
    if (loginBlocked({
      subject: companyId,
      ipAddress,
      nowMs: Date.now(),
      attempts: attempts.map((attempt) => ({ ...attempt, createdAtMs: attempt.createdAt.getTime() })),
    }).blocked) return { error: genericLoginError(locale, true) };

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { passwordHash: true, isActive: true },
    });
    if (!company?.isActive || !await verifyPassword(current, company.passwordHash)) {
      await prisma.loginAttempt.create({ data: { scope, subject: companyId, ipAddress, success: false } });
      return { error: tx(locale, "현재 비밀번호를 확인해 주세요.", "Check your current password.") };
    }

    const passwordHash = await hashPassword(next);
    const changed = await prisma.$transaction(async (db) => {
      const { count } = await db.company.updateMany({
        where: { id: companyId, isActive: true, passwordHash: company.passwordHash },
        data: { passwordHash, passwordChangedAt: new Date() },
      });
      if (!count) return false;
      await db.session.deleteMany({ where: { companyId, kind: "CUSTOMER" } });
      await writeAudit({ action: "CUSTOMER_PASSWORD_CHANGE", entityType: "Company", entityId: companyId, ipAddress }, db);
      return true;
    });
    if (!changed) return { error: tx(locale, "회사 설정이 변경되었습니다. 다시 로그인해 주세요.", "The company settings changed. Sign in again.") };
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(locale, "비밀번호를 변경하지 못했습니다.", "The password could not be changed.") };
  }
  await destroyCustomerSession();
  redirect("/?password=changed");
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
