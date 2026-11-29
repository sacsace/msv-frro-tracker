"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { companyListReturnTo } from "@/lib/domain/company-navigation";
import { companyAccessChangePlan } from "@/lib/domain/access";
import { writeAudit } from "@/lib/audit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { hashPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireAdmin, revokeCompanySessions } from "@/lib/session";
import { cancelUnsentForVisa } from "@/server/reminders";
import { checked, companyCreateSchema, companyUpdateSchema, contactSchema, field } from "@/lib/validation";

async function guard(formData: FormData) {
  const locale = await getLocale();
  const session = await requireAdmin();
  if (!csrfMatches(session.csrfToken, formData.get("csrf"))) {
    return {
      locale,
      session: null,
      ip: null,
      error: tx(locale, "요청을 확인할 수 없습니다. 페이지를 새로고침해 주세요.", "The request could not be verified. Refresh the page and try again."),
    };
  }
  return { locale, session, ip: clientIp(await headers()), error: null };
}

function savedCompanyHref(id: string, formData: FormData): string {
  const params = new URLSearchParams({ notice: "saved", returnTo: companyListReturnTo(field(formData, "returnTo")) });
  return "/admin/companies/" + id + "?" + params.toString();
}

function invalid(locale: Awaited<ReturnType<typeof getLocale>>): string {
  return tx(locale, "입력 내용을 확인해 주세요.", "Check the entered information.");
}

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const parsed = companyCreateSchema.safeParse({
    publicName: field(formData, "publicName"),
    password: field(formData, "password"),
    isActive: checked(formData, "isActive"),
    notificationLocale: field(formData, "notificationLocale"),
    notificationsEnabled: checked(formData, "notificationsEnabled"),
  });
  if (!parsed.success) return { error: invalid(guardResult.locale) };
  try {
    const company = await getPrisma().company.create({
      data: {
        publicName: parsed.data.publicName,
        passwordHash: await hashPassword(parsed.data.password),
        isActive: parsed.data.isActive,
        notificationLocale: parsed.data.notificationLocale,
        notificationsEnabled: parsed.data.notificationsEnabled,
      },
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "COMPANY_CREATE",
      entityType: "Company",
      entityId: company.id,
      ipAddress: guardResult.ip,
      metadata: { publicName: company.publicName },
    });
    revalidatePath("/admin/companies");
    redirect(`/admin/companies/${company.id}`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "회사를 저장하지 못했습니다. 이름이 중복되었을 수 있습니다.", "The company could not be saved. The name may already exist.") };
  }
}

export async function updateCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "companyId");
  const parsed = companyUpdateSchema.safeParse({
    publicName: field(formData, "publicName"),
    password: field(formData, "password"),
    isActive: checked(formData, "isActive"),
    notificationLocale: field(formData, "notificationLocale"),
    notificationsEnabled: checked(formData, "notificationsEnabled"),
  });
  if (!id) return { error: invalid(guardResult.locale) };
  if (!parsed.success) {
    const { publicName, password, notificationLocale } = parsed.error.flatten().fieldErrors;
    const { locale } = guardResult;
    if (publicName) return { error: tx(locale, "공개용 회사명을 1~160자로 입력해 주세요.", "Enter a public company name of 1–160 characters.") };
    if (password) return { error: tx(locale, "현재 비밀번호를 유지하려면 비워 두세요. 새 비밀번호는 8~200자여야 합니다.", "Leave the password blank to keep it, or enter a new password of 8–200 characters.") };
    if (notificationLocale) return { error: tx(locale, "알림 언어를 선택해 주세요.", "Select a notice language.") };
    return { error: invalid(locale) };
  }
  const passwordUpdated = parsed.data.password.length > 0;
  const plan = companyAccessChangePlan({ nextActive: parsed.data.isActive, passwordUpdated });
  try {
    await getPrisma().company.update({
      where: { id, deletedAt: null },
      data: {
        publicName: parsed.data.publicName,
        isActive: parsed.data.isActive,
        notificationLocale: parsed.data.notificationLocale,
        notificationsEnabled: parsed.data.notificationsEnabled,
        ...(passwordUpdated
          ? { passwordHash: await hashPassword(parsed.data.password), passwordChangedAt: new Date() }
          : {}),
      },
    });
    if (plan.revokeCustomerSessions) await revokeCompanySessions(id);
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: passwordUpdated ? "COMPANY_PASSWORD_RESET" : "COMPANY_UPDATE",
      entityType: "Company",
      entityId: id,
      ipAddress: guardResult.ip,
      metadata: { isActive: parsed.data.isActive, passwordUpdated, sessionsRevoked: plan.revokeCustomerSessions },
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "회사를 수정하지 못했습니다.", "The company could not be updated.") };
  }
  revalidatePath(`/admin/companies/${id}`);
  redirect(savedCompanyHref(id, formData));
}

export async function deleteCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };
  const id = field(formData, "companyId");
  const confirmation = field(formData, "confirmation").trim();
  if (!id || !confirmation) return { error: invalid(locale) };

  try {
    const deleted = await getPrisma().$transaction(async (db) => {
      const { count } = await db.company.updateMany({
        where: { id, publicName: confirmation, deletedAt: null },
        data: { deletedAt: new Date(), isActive: false },
      });
      if (!count) return false;
      await db.session.deleteMany({ where: { companyId: id, kind: "CUSTOMER" } });
      const visas = await db.visaRecord.findMany({ where: { applicant: { companyId: id } }, select: { id: true } });
      for (const visa of visas) await cancelUnsentForVisa(visa.id, db);
      await writeAudit({
        adminUserId: session.adminUserId,
        action: "COMPANY_DELETE",
        entityType: "Company",
        entityId: id,
        ipAddress: ip,
        metadata: { publicName: confirmation },
      }, db);
      return true;
    });
    if (!deleted) {
      return { error: tx(locale, "회사명이 일치하지 않거나 이미 삭제된 회사입니다.", "The company name did not match, or the company was already deleted.") };
    }
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(locale, "회사를 삭제하지 못했습니다. 회사 정보를 다시 확인해 주세요.", "The company could not be deleted. Check its details and try again.") };
  }

  revalidatePath("/admin/companies");
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/applicants");
  revalidatePath("/admin/applications");
  revalidatePath("/admin/notifications");
  revalidatePath("/dashboard");
  const returnTo = companyListReturnTo(field(formData, "returnTo"));
  redirect(returnTo + (returnTo.includes("?") ? "&" : "?") + "notice=deleted");
}

export async function addCompanyContact(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const companyId = field(formData, "companyId");
  const parsed = contactSchema.safeParse({
    name: field(formData, "name"),
    email: field(formData, "email"),
    isNotificationRecipient: checked(formData, "isNotificationRecipient"),
  });
  if (!parsed.success || !companyId) return { error: invalid(guardResult.locale) };
  try {
    await getPrisma().companyContact.create({ data: { company: { connect: { id: companyId, deletedAt: null } }, ...parsed.data } });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "COMPANY_CONTACT_ADD",
      entityType: "Company",
      entityId: companyId,
      ipAddress: guardResult.ip,
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "수신자를 추가하지 못했습니다.", "The recipient could not be added.") };
  }
  revalidatePath(`/admin/companies/${companyId}`);
  redirect(savedCompanyHref(companyId, formData));
}

export async function deleteCompanyContact(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/companies");
  const id = field(formData, "contactId");
  const contact = await getPrisma().companyContact.findUnique({ where: { id, company: { deletedAt: null } } });
  if (!contact) redirect("/admin/companies");
  await getPrisma().companyContact.delete({ where: { id } });
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: "COMPANY_CONTACT_DELETE",
    entityType: "Company",
    entityId: contact.companyId,
    ipAddress: guardResult.ip,
  });
  revalidatePath(`/admin/companies/${contact.companyId}`);
  redirect(savedCompanyHref(contact.companyId, formData));
}
