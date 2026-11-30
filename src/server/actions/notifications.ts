"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { isEmailAddress } from "@/lib/domain/recipients";
import { writeAudit } from "@/lib/audit";
import { clientIp, emailRuntime } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { encryptMailKey, MAIL_SETTINGS_ID, readMailSettings } from "@/lib/mail-settings";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireAdmin } from "@/lib/session";
import { cancelUnsentForVisa, deliverReminder } from "@/server/reminders";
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

export async function saveMailSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };
  if (session.role !== "ROOT") return { error: tx(locale, "ROOT 관리자만 발송 설정을 변경할 수 있습니다.", "Only ROOT can change sending settings.") };
  const runtime = emailRuntime();
  const from = runtime.gmail ? runtime.from : field(formData, "from").trim();
  const replyAddresses = field(formData, "replyTo").split(/[,;\s]+/).filter(Boolean);
  const replyTo = [...new Set(replyAddresses)].join(", ") || null;
  const apiKey = runtime.gmail ? "" : field(formData, "apiKey").trim();
  const live = checked(formData, "live");
  const fromAddress = /^([^<>\r\n]+) <([^<>\r\n]+)>$/.exec(from)?.[2] ?? from;
  if (from.length > 400 || !isEmailAddress(fromAddress) || replyAddresses.length > 10 || replyAddresses.some((address) => !isEmailAddress(address)) ||
      apiKey.length > 512 || /\s/.test(apiKey)) {
    return { error: tx(locale, "발신 주소, 회신 주소와 API 키 형식을 확인해 주세요.", "Check the sender, reply-to address and API key format.") };
  }
  try {
    const existing = await readMailSettings();
    if (live && runtime.gmail && !runtime.gmail.password) {
      return { error: tx(locale, "Gmail 앱 비밀번호를 서버 환경에 설정해 주세요.", "Configure the Gmail app password on the server.") };
    }
    if (live && !runtime.gmail && !apiKey && !existing?.encryptedApiKey && !runtime.apiKey) {
      return { error: tx(locale, "실제 발송을 사용하려면 API 키를 입력해 주세요.", "Enter an API key to enable live sending.") };
    }
    const encryptedApiKey = apiKey ? encryptMailKey(apiKey) : undefined;
    const data = { from, replyTo, live, encryptedApiKey };
    await getPrisma().$transaction(async (db) => {
      await db.mailSettings.upsert({
        where: { id: MAIL_SETTINGS_ID },
        create: { id: MAIL_SETTINGS_ID, ...data },
        update: data,
      });
      await writeAudit({
        adminUserId: session.adminUserId, action: "MAIL_SETTINGS_UPDATE", entityType: "MailSettings",
        entityId: MAIL_SETTINGS_ID, ipAddress: ip, metadata: { live, keyUpdated: Boolean(apiKey) },
      }, db);
    });
  } catch (cause) {
    unstable_rethrow(cause);
    return { error: tx(locale, "발송 설정을 저장하지 못했습니다.", "Could not save sending settings.") };
  }
  revalidatePath("/admin/notifications");
  redirect(notificationsHref("saved", field(formData, "companyId")));
}

export async function testMailConnection(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };
  const email = field(formData, "email").trim();
  if (!isEmailAddress(email)) return { error: tx(locale, "테스트 수신 주소를 확인해 주세요.", "Check the test recipient address.") };

  try {
    const message = tx(locale, "MSV FRRO Tracker System의 메일 발송 연결을 확인하기 위한 테스트입니다.", "This test checks email sending from MSV FRRO Tracker System.");
    const result = await sendEmail({
      to: email, subject: tx(locale, "MSV FRRO Tracker System 발송 테스트", "MSV FRRO Tracker System email test"),
      text: message, html: `<p>${message}</p>`, idempotencyKey: randomUUID(),
    }, "connection-test");
    await writeAudit({
      adminUserId: session.adminUserId, action: "MAIL_CONNECTION_TEST", entityType: "MailSettings",
      entityId: MAIL_SETTINGS_ID, ipAddress: ip, metadata: { result: result.outcome },
    });
    if (result.outcome === "previewed") {
      return { error: tx(locale, "미리보기로 처리했습니다. 실제 발송을 확인하려면 발송 설정을 켜고 다시 테스트하세요.", "Preview saved. Enable live sending to test actual delivery.") };
    }
    if (result.outcome === "blocked" && result.errorSummary?.includes("EMAIL_TEST_ALLOWLIST")) {
      return { error: tx(locale, "개발 환경에서 허용된 테스트 수신 주소를 사용해 주세요.", "Use a test recipient allowed in the development environment.") };
    }
    if (result.outcome === "uncertain") {
      return { error: tx(locale, "메일 제공자의 접수를 확인하지 못했습니다. 수신함과 제공자 로그를 확인해 주세요.", "Provider acceptance could not be confirmed. Check the inbox and provider logs.") };
    }
    if (result.outcome !== "accepted") {
      return { error: tx(locale, "테스트 발송에 실패했습니다. API 키와 발신 주소 설정을 확인해 주세요.", "Test sending failed. Check the API key and sender settings.") };
    }
  } catch (cause) {
    unstable_rethrow(cause);
    return { error: tx(locale, "테스트 결과를 확인하지 못했습니다.", "Could not confirm the test result.") };
  }
  const params = new URLSearchParams({ notice: "mail-test" });
  const companyId = field(formData, "companyId");
  if (companyId) params.set("companyId", companyId);
  redirect(`/admin/notifications?${params}`);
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
    if (result === "skipped") {
      return { error: tx(guardResult.locale, "만료일이 등록된 비자를 선택해 주세요.", "Select a visa with a recorded expiry date.") };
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

export async function setVisaNotifications(_previous: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };

  const [operation, individualId] = field(formData, "operation").split(":");
  const enabled = operation === "enable";
  const ids = individualId ? [individualId] : [...new Set(formData.getAll("visaId").filter((id): id is string => typeof id === "string" && id.length > 0))];
  const companyId = field(formData, "companyId");
  if ((operation !== "enable" && operation !== "disable") || !ids.length) {
    return { error: tx(locale, "알림을 변경할 항목을 선택해 주세요.", "Select the records to update.") };
  }

  try {
    await getPrisma().$transaction(async (db) => {
      const changed = await db.visaRecord.updateManyAndReturn({
        where: {
          id: { in: ids },
          isCurrent: true,
          notificationsEnabled: !enabled,
          applicant: {
            deletedAt: null,
            company: { deletedAt: null },
            ...(companyId ? { companyId } : {}),
          },
        },
        data: { notificationsEnabled: enabled },
        select: { id: true },
      });
      if (!changed.length) return;
      if (!enabled) await cancelUnsentForVisa(changed.map(({ id }) => id), db);
      await db.auditLog.createMany({
        data: changed.map(({ id }) => ({
          adminUserId: session.adminUserId,
          action: enabled ? "VISA_NOTIFY_ON" : "VISA_NOTIFY_OFF",
          entityType: "VisaRecord",
          entityId: id,
          ipAddress: ip,
        })),
      });
    });
  } catch (cause) {
    unstable_rethrow(cause);
    return { error: tx(locale, "알림 설정을 저장하지 못했습니다.", "Could not save notice settings.") };
  }

  revalidatePath("/admin/notifications");
  redirect(notificationsHref("saved", companyId) + "&panel=visa-alerts");
}
