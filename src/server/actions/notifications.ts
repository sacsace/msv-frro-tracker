"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { isEmailAddress } from "@/lib/domain/recipients";
import { writeAudit } from "@/lib/audit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireAdmin } from "@/lib/session";
import { deliverReminder } from "@/server/reminders";
import { checked, field, localeSchema } from "@/lib/validation";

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

function notificationsHref(notice: "saved" | "test", companyId: string): string {
  const params = new URLSearchParams({ notice });
  if (companyId) params.set("companyId", companyId);
  return "/admin/notifications?" + params.toString();
}

export async function saveCompanyNoticeSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };
  const id = field(formData, "companyId");
  const language = localeSchema.safeParse(field(formData, "notificationLocale"));
  if (!id || !language.success) {
    return { error: tx(locale, "회사와 발송 언어를 확인해 주세요.", "Check the company and email language.") };
  }

  const notificationsEnabled = checked(formData, "notificationsEnabled");
  try {
    const saved = await getPrisma().$transaction(async (db) => {
      const { count } = await db.company.updateMany({
        where: { id, deletedAt: null },
        data: { notificationsEnabled, notificationLocale: language.data },
      });
      if (!count) return false;
      await writeAudit({
        adminUserId: session.adminUserId,
        action: "COMPANY_NOTICE_SETTINGS_UPDATE",
        entityType: "Company",
        entityId: id,
        ipAddress: ip,
        metadata: { notificationsEnabled, notificationLocale: language.data },
      }, db);
      return true;
    });
    if (!saved) return { error: tx(locale, "회사를 찾을 수 없습니다.", "Company not found.") };
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(locale, "메일 설정을 저장하지 못했습니다.", "The email settings could not be saved.") };
  }

  revalidatePath("/admin/notifications");
  revalidatePath("/admin/companies");
  revalidatePath("/admin/companies/" + id);
  redirect(notificationsHref("saved", id));
}

export async function sendTestEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const visaId = field(formData, "visaId");
  const email = field(formData, "email").trim();
  if (!visaId || !isEmailAddress(email)) {
    return { error: tx(guardResult.locale, "비자와 테스트 수신 주소를 확인해 주세요.", "Check the visa and test recipient.") };
  }
  try {
    const result = await deliverReminder({
      visaId,
      recipientEmail: email,
      recipientRole: "MSV",
      kind: "TEST",
      dedupeKey: null,
      adminUserId: guardResult.session.adminUserId,
      manualReason: "test",
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "EMAIL_TEST",
      entityType: "VisaRecord",
      entityId: visaId,
      ipAddress: guardResult.ip,
      metadata: { result },
    });
    if (result === "previewed") {
      return {
        error: tx(
          guardResult.locale,
          "이메일 제공자가 없어 미리보기만 저장했습니다. 발송 성공으로 기록하지 않았습니다.",
          "No email provider is configured, so only a preview was saved. It was not recorded as sent.",
        ),
      };
    }
    if (result === "blocked") {
      return {
        error: tx(
          guardResult.locale,
          "개발 환경에서는 EMAIL_TEST_ALLOWLIST에 있는 주소로만 보낼 수 있습니다.",
          "Development sends are limited to EMAIL_TEST_ALLOWLIST.",
        ),
      };
    }
    if (result !== "accepted") {
      return { error: tx(guardResult.locale, "테스트 메일을 보내지 못했습니다.", "The test email was not sent.") };
    }
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "테스트 메일을 보내지 못했습니다.", "The test email was not sent.") };
  }
  revalidatePath("/admin/notifications");
  redirect(notificationsHref("test", field(formData, "companyId")));
}

export async function retryDelivery(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/notifications");
  const id = field(formData, "deliveryId");
  const delivery = await getPrisma().emailDelivery.findUnique({ where: { id } });
  if (!delivery || (delivery.state !== "FAILED" && delivery.state !== "PREVIEWED")) redirect("/admin/notifications");
  const result = await deliverReminder({
    visaId: delivery.visaRecordId,
    recipientEmail: delivery.recipientEmail,
    recipientRole: delivery.recipientRole,
    kind: delivery.kind === "TEST" || delivery.kind === "MANUAL" ? delivery.kind : delivery.kind,
    dedupeKey: delivery.dedupeKey,
    existingDeliveryId: delivery.id,
    adminUserId: guardResult.session.adminUserId,
  });
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: "EMAIL_RETRY",
    entityType: "EmailDelivery",
    entityId: delivery.id,
    ipAddress: guardResult.ip,
    metadata: { result },
  });
  revalidatePath("/admin/notifications");
  redirect(`/admin/notifications/${delivery.id}?notice=saved`);
}

export async function manualResend(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const visaId = field(formData, "visaId");
  const email = field(formData, "email").trim();
  const reason = field(formData, "reason").trim();
  const confirmed = checked(formData, "confirmed");
  if (!visaId || !isEmailAddress(email) || reason.length < 2 || !confirmed) {
    return {
      error: tx(
        guardResult.locale,
        "수신자, 내용 확인, 발송 사유를 모두 입력해 주세요.",
        "Confirm the recipient and content, then enter a reason.",
      ),
    };
  }
  try {
    const result = await deliverReminder({
      visaId,
      recipientEmail: email,
      recipientRole: field(formData, "role") === "MSV" ? "MSV" : "CUSTOMER",
      kind: "MANUAL",
      dedupeKey: null,
      adminUserId: guardResult.session.adminUserId,
      manualReason: reason,
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "EMAIL_MANUAL",
      entityType: "VisaRecord",
      entityId: visaId,
      ipAddress: guardResult.ip,
      metadata: { result },
    });
    if (result === "previewed") {
      return {
        error: tx(
          guardResult.locale,
          "미리보기만 저장했습니다. 실제 발송 성공으로 기록하지 않았습니다.",
          "Only a preview was saved. It was not recorded as sent.",
        ),
      };
    }
    if (result !== "accepted") {
      return { error: tx(guardResult.locale, "수동 메일을 보내지 못했습니다.", "The manual email was not sent.") };
    }
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "수동 메일을 보내지 못했습니다.", "The manual email was not sent.") };
  }
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?notice=saved");
}

export async function setVisaNotifications(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/notifications");
  const visaId = field(formData, "visaId");
  const enabled = checked(formData, "notificationsEnabled");
  await getPrisma().visaRecord.update({ where: { id: visaId }, data: { notificationsEnabled: enabled } });
  if (!enabled) {
    const { cancelUnsentForVisa } = await import("@/server/reminders");
    await cancelUnsentForVisa(visaId);
  }
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: enabled ? "VISA_NOTIFY_ON" : "VISA_NOTIFY_OFF",
    entityType: "VisaRecord",
    entityId: visaId,
    ipAddress: guardResult.ip,
  });
  revalidatePath("/admin/notifications");
  redirect(notificationsHref("saved", field(formData, "companyId")));
}
