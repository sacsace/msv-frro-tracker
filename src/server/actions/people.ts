"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { dateToUtcNoon, utcDateToIso } from "@/lib/domain/dates";
import { isEmailAddress } from "@/lib/domain/recipients";
import { writeAudit } from "@/lib/audit";
import { clientIp } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireAdmin } from "@/lib/session";
import { cancelUnsentForVisa } from "@/server/reminders";
import { applicantSchema, checked, field, initialVisaSchema, visaSchema } from "@/lib/validation";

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

function invalid(locale: Awaited<ReturnType<typeof getLocale>>): string {
  return tx(locale, "입력 내용을 확인해 주세요.", "Check the entered information.");
}

function emailLines(value: string): string[] {
  return value.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean);
}

export async function saveApplicant(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  const session = guardResult.session;
  if (!session) return { error: guardResult.error };
  const id = field(formData, "applicantId");
  const overrides = emailLines(field(formData, "overrideNotificationEmails"));
  if (overrides.some((email) => !isEmailAddress(email))) return { error: invalid(guardResult.locale) };
  const parsed = applicantSchema.safeParse({
    companyId: field(formData, "companyId"),
    fullName: field(formData, "fullName"),
    englishName: field(formData, "englishName"),
    passportNumber: field(formData, "passportNumber"),
    nationality: field(formData, "nationality"),
    rosterNote: field(formData, "rosterNote"),
    msvOwnerId: field(formData, "msvOwnerId"),
    overrideNotificationEmails: overrides,
  });
  if (!parsed.success) return { error: invalid(guardResult.locale) };
  const company = await getPrisma().company.findUnique({ where: { id: parsed.data.companyId, deletedAt: null }, select: { id: true } });
  if (!company) return { error: invalid(guardResult.locale) };
  try {
    const applicantData = parsed.data;
    const initialVisa = id ? null : initialVisaSchema.safeParse({
      visaType: field(formData, "visaType"),
      visaNumber: field(formData, "visaNumber"),
      startsOn: field(formData, "startsOn"),
      expiresOn: field(formData, "expiresOn"),
    });
    if (initialVisa && (!initialVisa.success || !applicantData.englishName || !applicantData.passportNumber || !applicantData.msvOwnerId || !overrides.length)) {
      return { error: invalid(guardResult.locale) };
    }
    const saved = await getPrisma().$transaction(async (db) => {
      const { companyId, ...profile } = applicantData;
      let applicant;
      if (id) {
        applicant = await db.applicant.update({
          where: { id, deletedAt: null, company: { deletedAt: null } },
          data: profile,
        });
      } else if (initialVisa?.success) {
        const owner = await db.adminUser.findFirst({
          where: { id: profile.msvOwnerId ?? "", role: "ADMIN", isActive: true },
          select: { id: true },
        });
        if (!owner) return null;
        const activeCompany = await db.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Company"
          WHERE "id" = ${companyId} AND "deletedAt" IS NULL
          FOR UPDATE
        `;
        if (!activeCompany.length) return null;
        const [roster] = await db.$queryRaw<{ listNo: string }[]>`
          SELECT (COALESCE(MAX(substring(btrim("listNo") from '^[0-9]+')::numeric), 0) + 1)::text AS "listNo"
          FROM "Applicant"
          WHERE "companyId" = ${companyId}
        `;
        const { visaType, visaNumber, startsOn, expiresOn } = initialVisa.data;
        applicant = await db.applicant.create({
          data: {
            companyId, ...profile, listNo: roster.listNo,
            visas: { create: { visaType, visaNumber, startsOn: dateToUtcNoon(startsOn), expiresOn: dateToUtcNoon(expiresOn) } },
          },
        });
      }
      if (!applicant) return null;
      await writeAudit({
        adminUserId: session.adminUserId,
        action: id ? "APPLICANT_UPDATE" : "APPLICANT_CREATE",
        entityType: "Applicant",
        entityId: applicant.id,
        ipAddress: guardResult.ip,
      }, db);
      return applicant;
    });
    if (!saved) return { error: invalid(guardResult.locale) };
    revalidatePath("/admin/applicants");
    redirect(`/admin/applicants/${saved.id}?notice=saved`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "신청자를 저장하지 못했습니다.", "The applicant could not be saved.") };
  }
}

export async function deleteApplicant(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, session, ip, error } = await guard(formData);
  if (!session) return { error };
  const id = field(formData, "applicantId");
  const confirmation = field(formData, "confirmation").trim();
  if (!id || !confirmation) return { error: invalid(locale) };
  try {
    const deleted = await getPrisma().$transaction(async (db) => {
      const { count } = await db.applicant.updateMany({
        where: { id, fullName: confirmation, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (!count) return false;
      const visas = await db.visaRecord.findMany({ where: { applicantId: id }, select: { id: true } });
      for (const visa of visas) await cancelUnsentForVisa(visa.id, db);
      await writeAudit({ adminUserId: session.adminUserId, action: "APPLICANT_DELETE", entityType: "Applicant", entityId: id, ipAddress: ip }, db);
      return true;
    });
    if (!deleted) {
      return { error: tx(locale, "이름이 일치하지 않거나 이미 삭제된 신청자입니다.", "The name did not match, or the applicant was already deleted.") };
    }
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(locale, "신청자를 삭제하지 못했습니다.", "The applicant could not be deleted.") };
  }

  revalidatePath("/admin/applicants");
  revalidatePath("/admin/companies");
  revalidatePath("/admin");
  revalidatePath("/admin/applications");
  revalidatePath("/admin/notifications");
  revalidatePath("/dashboard");
  redirect("/admin/applicants?notice=deleted");
}

export async function saveVisa(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const applicantId = field(formData, "applicantId");
  const visaId = field(formData, "visaId");
  const parsed = visaSchema.safeParse({
    visaType: field(formData, "visaType"),
    visaNumber: formData.has("visaNumber") ? field(formData, "visaNumber") : undefined,
    startsOn: field(formData, "startsOn"),
    expiresOn: field(formData, "expiresOn"),
    frroValidFrom: field(formData, "frroValidFrom"),
    frroValidTo: field(formData, "frroValidTo"),
    isCurrent: checked(formData, "isCurrent"),
    notificationsEnabled: checked(formData, "notificationsEnabled"),
  });
  if (!parsed.success || !applicantId) return { error: invalid(guardResult.locale) };
  try {
    await getPrisma().$transaction(async (tx) => {
      const applicant = await tx.$queryRaw<{ id: string }[]>`
        SELECT a."id" FROM "Applicant" a
        JOIN "Company" c ON c."id" = a."companyId"
        WHERE a."id" = ${applicantId} AND a."deletedAt" IS NULL AND c."deletedAt" IS NULL
        FOR UPDATE OF a
      `;
      if (!applicant.length) throw new Error("Applicant not found");
      const previous = visaId ? await tx.visaRecord.findFirst({ where: { id: visaId, applicantId } }) : null;
      if (visaId && !previous) throw new Error("Visa not found");
      const firstVisa = await tx.visaRecord.findFirst({
        where: { applicantId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      const allowsRpDates = !firstVisa || firstVisa.id === visaId || Boolean(previous?.frroValidFrom || previous?.frroValidTo);
      const previousExpiry = previous?.expiresOn ? utcDateToIso(previous.expiresOn) : null;
      const expiryChanged = previousExpiry !== parsed.data.expiresOn;
      if (parsed.data.isCurrent) {
        const ended = await tx.visaRecord.findMany({
          where: { applicantId, isCurrent: true, id: { not: visaId } },
          select: { id: true },
        });
        await tx.visaRecord.updateMany({
          where: { id: { in: ended.map((visa) => visa.id) } },
          data: { isCurrent: false, endedAt: new Date() },
        });
        for (const visa of ended) await cancelUnsentForVisa(visa.id, tx);
      }
      const data = {
        visaType: parsed.data.visaType,
        visaNumber: parsed.data.visaNumber,
        startsOn: parsed.data.startsOn ? dateToUtcNoon(parsed.data.startsOn) : null,
        expiresOn: parsed.data.expiresOn ? new Date(`${parsed.data.expiresOn}T00:00:00.000Z`) : null,
        frroValidFrom: allowsRpDates && parsed.data.frroValidFrom ? new Date(`${parsed.data.frroValidFrom}T00:00:00.000Z`) : null,
        frroValidTo: allowsRpDates && parsed.data.frroValidTo ? new Date(`${parsed.data.frroValidTo}T00:00:00.000Z`) : null,
        isCurrent: parsed.data.isCurrent,
        notificationsEnabled: parsed.data.notificationsEnabled,
        endedAt: parsed.data.isCurrent ? null : new Date(),
      };
      const saved = previous
        ? await tx.visaRecord.update({ where: { id: previous.id }, data })
        : await tx.visaRecord.create({ data: { applicantId, ...data } });
      if (expiryChanged || !parsed.data.isCurrent || !parsed.data.notificationsEnabled || !parsed.data.expiresOn) {
        await tx.emailDelivery.updateMany({
          where: {
            visaRecordId: saved.id,
            kind: { in: ["SCHEDULED", "CATCHUP"] },
            state: { in: ["PENDING", "FAILED", "PREVIEWED"] },
          },
          data: { state: "CANCELLED", dedupeKey: null, nextRetryAt: null },
        });
      }
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: visaId ? "VISA_UPDATE" : "VISA_CREATE",
      entityType: "Applicant",
      entityId: applicantId,
      ipAddress: guardResult.ip,
      metadata: { expiresOn: parsed.data.expiresOn, isCurrent: parsed.data.isCurrent },
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "비자 정보를 저장하지 못했습니다.", "The visa record could not be saved.") };
  }
  revalidatePath(`/admin/applicants/${applicantId}`);
  redirect(`/admin/applicants/${applicantId}?notice=saved`);
}

export async function endVisa(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/applicants");
  const visaId = field(formData, "visaId");
  const visa = await getPrisma().visaRecord.findUnique({ where: { id: visaId, applicant: { deletedAt: null, company: { deletedAt: null } } }, select: { id: true, applicantId: true } });
  if (!visa) redirect("/admin/applicants");
  await getPrisma().visaRecord.update({
    where: { id: visa.id },
    data: { isCurrent: false, endedAt: new Date(), notificationsEnabled: false },
  });
  await cancelUnsentForVisa(visa.id);
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: "VISA_END",
    entityType: "VisaRecord",
    entityId: visa.id,
    ipAddress: guardResult.ip,
  });
  revalidatePath(`/admin/applicants/${visa.applicantId}`);
  redirect(`/admin/applicants/${visa.applicantId}?notice=saved`);
}
