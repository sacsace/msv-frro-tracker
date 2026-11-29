import type { Prisma } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { buildReminderContent } from "@/lib/domain/email-template";
import { dateToUtcNoon, daysBetween, formatIsoDate, kolkataLocalToUtc, kolkataToday, utcDateToIso } from "@/lib/domain/dates";
import {
  nextRetryDelayMs,
  planVisaReminder,
  shouldCancelUnsent,
  STALE_SENDING_MS,
  type NotificationKind,
  type OperationalKind,
} from "@/lib/domain/reminders";
import { appUrl, defaultMsvEmail, emailRuntime } from "@/lib/env";
import { readMailSettings } from "@/lib/mail-settings";
import { sendEmail } from "@/lib/email";
import { getPrisma } from "@/lib/prisma";
import { randomToken } from "@/lib/tokens";

const activeRenewal: Prisma.ApplicationWhereInput = {
  isArchived: false,
  serviceType: { in: ["FRRO_REGISTRATION", "VISA_EXTENSION", "VISA_CONVERSION"] },
  stage: { not: "COMPLETED" },
  status: { notIn: ["REJECTED", "CANCELLED"] },
};

function matchesVisa(visaId: string, applications: { visaRecordId: string | null }[]) {
  return applications.some(({ visaRecordId }) => !visaRecordId || visaRecordId === visaId);
}

type DeliveryResult = "accepted" | "previewed" | "failed" | "uncertain" | "blocked" | "skipped";

function isUniqueConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function acquireLock(owner: string): Promise<boolean> {
  const rows = await getPrisma().$queryRaw<Array<{ name: string }>>`
    INSERT INTO "SchedulerLock" ("name", "owner", "lockedUntil", "updatedAt")
    VALUES ('visa-reminder', ${owner}, NOW() + INTERVAL '10 minutes', NOW())
    ON CONFLICT ("name") DO UPDATE
    SET "owner" = EXCLUDED."owner",
        "lockedUntil" = EXCLUDED."lockedUntil",
        "updatedAt" = NOW()
    WHERE "SchedulerLock"."lockedUntil" < NOW()
    RETURNING "name"
  `;
  return rows.length > 0;
}

async function releaseLock(owner: string): Promise<void> {
  await getPrisma().$executeRaw`
    UPDATE "SchedulerLock"
    SET "lockedUntil" = NOW(), "updatedAt" = NOW()
    WHERE "name" = 'visa-reminder' AND "owner" = ${owner}
  `;
}

export async function cancelUnsentForVisa(visaId: string | string[], db: Pick<Prisma.TransactionClient, "emailDelivery" | "notificationJob"> = getPrisma()): Promise<void> {
  await db.emailDelivery.updateMany({
    where: {
      visaRecordId: typeof visaId === "string" ? visaId : { in: visaId },
      kind: { in: ["SCHEDULED", "CATCHUP"] },
      state: { in: ["PENDING", "FAILED", "PREVIEWED"] },
    },
    data: { state: "CANCELLED", dedupeKey: null, nextRetryAt: null },
  });
  await db.notificationJob.updateMany({
    where: {
      visaRecordId: typeof visaId === "string" ? visaId : { in: visaId },
      state: { in: ["PENDING", "PROCESSING", "FAILED", "NEEDS_REVIEW", "PARTIAL"] },
    },
    data: { state: "CANCELLED" },
  });
}

async function cancelStaleDeliveries(now: Date): Promise<void> {
  const prisma = getPrisma();
  const open = await prisma.emailDelivery.findMany({
    where: {
      kind: { in: ["SCHEDULED", "CATCHUP"] },
      state: { in: ["PENDING", "FAILED", "PREVIEWED", "SENDING"] },
    },
    select: { id: true, state: true, expiresOn: true, createdAt: true, updatedAt: true, visaRecordId: true },
  });
  if (open.length === 0) return;
  const visas = await prisma.visaRecord.findMany({
    where: { id: { in: [...new Set(open.map((delivery) => delivery.visaRecordId))] } },
    include: { applicant: { include: { company: { select: { isActive: true, deletedAt: true } }, applications: { where: activeRenewal, select: { visaRecordId: true } } } } },
  });
  const byId = new Map(visas.map((visa) => [visa.id, visa]));
  const cancelIds: string[] = [];
  const uncertainIds: string[] = [];
  const today = kolkataToday(now);
  for (const delivery of open) {
    const visa = byId.get(delivery.visaRecordId);
    const cancel = shouldCancelUnsent({
      deliveryExpiresOn: utcDateToIso(delivery.expiresOn),
      currentExpiresOn: visa?.expiresOn ? utcDateToIso(visa.expiresOn) : null,
      isCurrent: visa?.isCurrent ?? false,
      notificationsEnabled: visa?.notificationsEnabled ?? false,
      companyActive: visa?.applicant.deletedAt === null && visa.applicant.company.deletedAt === null && visa.applicant.company.isActive,
    });
    const obsolete = cancel || Boolean(visa && matchesVisa(visa.id, visa.applicant.applications)) || kolkataToday(delivery.createdAt) !== today;
    if (obsolete && delivery.state !== "SENDING") cancelIds.push(delivery.id);
    if (delivery.state === "SENDING" && now.getTime() - delivery.updatedAt.getTime() >= STALE_SENDING_MS) {
      uncertainIds.push(delivery.id);
    }
  }
  if (cancelIds.length > 0) {
    await prisma.emailDelivery.updateMany({
      where: { id: { in: cancelIds }, state: { in: ["PENDING", "FAILED", "PREVIEWED"] } },
      data: { state: "CANCELLED", dedupeKey: null, nextRetryAt: null },
    });
    await prisma.notificationJob.updateMany({
      where: { deliveries: { some: { id: { in: cancelIds } }, none: { state: { not: "CANCELLED" } } } },
      data: { state: "CANCELLED" },
    });
  }
  if (uncertainIds.length > 0) {
    await prisma.emailDelivery.updateMany({
      where: { id: { in: uncertainIds }, state: "SENDING" },
      data: {
        state: "UNCERTAIN",
        errorSummary: "발송 결과가 확인되지 않아 자동 재발송하지 않았습니다.",
        nextRetryAt: null,
      },
    });
  }
}

async function loadVisa(visaId: string) {
  return getPrisma().visaRecord.findUnique({
    where: { id: visaId },
    include: {
      applicant: {
        include: {
          company: { include: { contacts: true } },
          applications: { where: activeRenewal, select: { visaRecordId: true } },
          msvOwner: { select: { id: true, name: true, email: true, isActive: true } },
        },
      },
    },
  });
}

async function ensureJob(input: {
  visaId: string;
  expiresOn: string;
  scheduledFor: string;
  kind: OperationalKind;
}) {
  const prisma = getPrisma();
  const operationalKey = `${input.visaId}|${input.expiresOn}|${input.scheduledFor}`;
  const existing = await prisma.notificationJob.findUnique({ where: { operationalKey } });
  if (existing) return existing;
  try {
    return await prisma.notificationJob.create({
      data: {
        visaRecordId: input.visaId,
        expiresOn: dateToUtcNoon(input.expiresOn),
        scheduledFor: dateToUtcNoon(input.scheduledFor),
        kind: input.kind,
        state: "PROCESSING",
        operationalKey,
      },
    });
  } catch (error) {
    if (!isUniqueConflict(error)) throw error;
    return prisma.notificationJob.findUniqueOrThrow({ where: { operationalKey } });
  }
}

export async function deliverReminder(input: {
  visaId: string;
  recipientEmail: string;
  recipientRole: "CUSTOMER" | "MSV";
  kind: NotificationKind;
  dedupeKey: string | null;
  existingDeliveryId?: string;
  adminUserId?: string;
  manualReason?: string;
  now?: Date;
}): Promise<DeliveryResult> {
  const now = input.now ?? new Date();
  const prisma = getPrisma();
  const visa = await loadVisa(input.visaId);
  if (!visa?.expiresOn || visa.applicant.deletedAt || visa.applicant.company.deletedAt) return "skipped";
  const expiresOn = utcDateToIso(visa.expiresOn);
  const today = kolkataToday(now);
  const daysRemaining = daysBetween(today, expiresOn);
  const operational = input.kind === "SCHEDULED" || input.kind === "CATCHUP";
  if (operational && input.recipientRole === "CUSTOMER" && !visa.applicant.company.notificationsEnabled) return "skipped";
  if ((input.kind === "SCHEDULED" || input.kind === "CATCHUP") && daysRemaining < 0) {
    if (input.existingDeliveryId) {
      await prisma.emailDelivery.update({
        where: { id: input.existingDeliveryId },
        data: { state: "CANCELLED", dedupeKey: null, nextRetryAt: null },
      });
    }
    return "skipped";
  }
  if (
    (input.kind === "SCHEDULED" || input.kind === "CATCHUP") &&
    (!visa.isCurrent || !visa.notificationsEnabled || !visa.applicant.company.isActive || matchesVisa(visa.id, visa.applicant.applications))
  ) {
    return "skipped";
  }

  const locale = visa.applicant.company.notificationLocale;
  const owner = visa.applicant.msvOwner?.isActive ? visa.applicant.msvOwner : null;
  const content = buildReminderContent({
    locale,
    kind: input.kind,
    companyName: visa.applicant.company.publicName,
    applicantName: visa.applicant.fullName,
    visaType: visa.visaType,
    expiresOnLabel: formatIsoDate(expiresOn, locale),
    daysRemaining,
    msvContactName: owner?.name ?? null,
    msvContactEmail: owner?.email ?? defaultMsvEmail(),
    loginUrl: appUrl(),
  });
  const snapshot = {
    companyName: visa.applicant.company.publicName,
    applicantName: visa.applicant.fullName,
    visaType: visa.visaType,
    expiresOn,
    daysRemaining,
    locale,
    kind: input.kind,
    loginUrl: appUrl(),
  };

  let deliveryId = input.existingDeliveryId ?? null;
  let attemptCount = 1;
  let idempotencyKey = input.dedupeKey ? `${input.dedupeKey}:attempt:1` : `${input.kind.toLowerCase()}:${randomToken(18)}`;

  if (deliveryId) {
    const current = await prisma.emailDelivery.findUnique({ where: { id: deliveryId } });
    if (!current || (operational && kolkataToday(current.createdAt) !== today)) return "skipped";
    if (current.state === "ACCEPTED" || current.state === "UNCERTAIN") return "skipped";
    attemptCount = current.attemptCount + 1;
    idempotencyKey = input.dedupeKey
      ? `${input.dedupeKey}:attempt:${attemptCount}`
      : `${input.kind.toLowerCase()}:${randomToken(18)}`;
    const claimed = await prisma.emailDelivery.updateMany({
      where: {
        id: deliveryId,
        state: { in: ["FAILED", "PENDING", "PREVIEWED"] },
      },
      data: {
        state: "SENDING",
        attemptCount,
        idempotencyKey,
        kind: input.kind,
        errorSummary: null,
        subjectSnapshot: content.subject,
        contentSnapshot: snapshot,
      },
    });
    if (claimed.count !== 1) return "skipped";
  } else {
    try {
      const created = await prisma.emailDelivery.create({
        data: {
          visaRecordId: visa.id,
          expiresOn: dateToUtcNoon(expiresOn),
          recipientEmail: input.recipientEmail,
          recipientRole: input.recipientRole,
          locale,
          kind: input.kind,
          state: "SENDING",
          idempotencyKey,
          dedupeKey: input.dedupeKey,
          attemptCount,
          subjectSnapshot: content.subject,
          contentSnapshot: snapshot,
          triggeredByAdminId: input.adminUserId ?? null,
          manualReason: input.manualReason ?? null,
        },
      });
      deliveryId = created.id;
    } catch (error) {
      if (isUniqueConflict(error)) return "skipped";
      throw error;
    }
  }

  const activeApplicant = await prisma.applicant.count({
    where: {
      id: visa.applicantId,
      deletedAt: null,
      company: { deletedAt: null, ...(operational ? { isActive: true } : {}) },
      ...(operational ? {
        applications: { none: { ...activeRenewal, OR: [{ visaRecordId: null }, { visaRecordId: visa.id }] } },
        visas: { some: { id: visa.id, isCurrent: true, notificationsEnabled: true, expiresOn: visa.expiresOn } },
      } : {}),
    },
  });
  if (!activeApplicant) {
    await prisma.emailDelivery.updateMany({
      where: { id: deliveryId, state: "SENDING" },
      data: { state: "CANCELLED", dedupeKey: null, nextRetryAt: null },
    });
    return "skipped";
  }

  const result = await sendEmail({
    to: input.recipientEmail,
    subject: content.subject,
    text: content.text,
    html: content.html,
    idempotencyKey,
  });
  const delay = nextRetryDelayMs(attemptCount);
  if (result.outcome === "accepted") {
    await prisma.emailDelivery.update({
      where: { id: deliveryId },
      data: {
        state: "ACCEPTED",
        providerMessageId: result.providerMessageId,
        acceptedAt: now,
        errorSummary: null,
        nextRetryAt: null,
      },
    });
    return "accepted";
  }
  if (result.outcome === "previewed") {
    await prisma.emailDelivery.update({
      where: { id: deliveryId },
      data: { state: "PREVIEWED", providerMessageId: null, errorSummary: null, nextRetryAt: null },
    });
    return "previewed";
  }
  if (result.outcome === "uncertain") {
    await prisma.emailDelivery.update({
      where: { id: deliveryId },
      data: { state: "UNCERTAIN", errorSummary: result.errorSummary, nextRetryAt: null },
    });
    return "uncertain";
  }
  await prisma.emailDelivery.update({
    where: { id: deliveryId },
    data: {
      state: "FAILED",
      errorSummary: result.errorSummary,
      nextRetryAt: delay === null ? null : new Date(now.getTime() + delay),
    },
  });
  return result.outcome === "blocked" ? "blocked" : "failed";
}

export type ReminderRunReport = {
  locked: boolean;
  visas: number;
  accepted: number;
  previewed: number;
  failed: number;
  uncertain: number;
  blocked: number;
  skipped: number;
  missingCustomerRecipient: number;
};

export async function runVisaReminders(now = new Date()): Promise<ReminderRunReport> {
  const owner = randomUUID();
  const locked = await acquireLock(owner);
  const report: ReminderRunReport = {
    locked: !locked,
    visas: 0,
    accepted: 0,
    previewed: 0,
    failed: 0,
    uncertain: 0,
    blocked: 0,
    skipped: 0,
    missingCustomerRecipient: 0,
  };
  if (!locked) return report;

  try {
    await cancelStaleDeliveries(now);
    const prisma = getPrisma();
    const visas = await prisma.visaRecord.findMany({
      where: { isCurrent: true, applicant: { deletedAt: null, company: { deletedAt: null } } },
      include: {
        applicant: {
          include: {
            company: { include: { contacts: true } },
            applications: { where: activeRenewal, select: { visaRecordId: true } },
            msvOwner: { select: { email: true, isActive: true } },
          },
        },
      },
    });
    const today = kolkataToday(now);
    const dayStart = kolkataLocalToUtc(`${today}T00:00`);
    const settings = await readMailSettings();
    const previewMode = settings ? !settings.live : emailRuntime().mode === "preview";
    for (const visa of visas) {
      const existing = await prisma.emailDelivery.findMany({
        where: {
          visaRecordId: visa.id, kind: { in: ["SCHEDULED", "CATCHUP"] },
          OR: [{ createdAt: { gte: dayStart } }, { acceptedAt: { gte: dayStart } }],
        },
      });
      const plan = planVisaReminder({
        visaId: visa.id,
        today,
        nowMs: now.getTime(),
        previewMode,
        hasActiveRenewal: matchesVisa(visa.id, visa.applicant.applications),
        companyActive: visa.applicant.company.isActive,
        companyNotificationsEnabled: visa.applicant.company.notificationsEnabled,
        isCurrent: visa.isCurrent,
        notificationsEnabled: visa.notificationsEnabled,
        expiresOn: visa.expiresOn ? utcDateToIso(visa.expiresOn) : null,
        companyEmails: visa.applicant.company.contacts
          .filter((contact) => contact.isNotificationRecipient)
          .map((contact) => contact.email),
        overrideEmails: visa.applicant.overrideNotificationEmails,
        msvOwnerEmail: visa.applicant.msvOwner?.isActive ? visa.applicant.msvOwner.email : null,
        defaultMsvEmail: defaultMsvEmail(),
        existing: existing.map((delivery) => ({
          email: delivery.recipientEmail,
          state: delivery.state,
          expiresOn: utcDateToIso(delivery.expiresOn),
          kind: delivery.kind,
          attemptCount: delivery.attemptCount,
          nextRetryAtMs: delivery.nextRetryAt?.getTime() ?? null,
          updatedAtMs: delivery.updatedAt.getTime(),
          createdAtMs: delivery.createdAt.getTime(),
          acceptedAtMs: delivery.acceptedAt?.getTime(),
          dedupeKey: delivery.dedupeKey,
        })),
      });
      if (plan.window.phase !== "due") continue;
      report.visas += 1;
      if (plan.missingCustomerRecipient) report.missingCustomerRecipient += 1;
      const job = await ensureJob({
        visaId: visa.id,
        expiresOn: plan.window.expiresOn,
        scheduledFor: today,
        kind: plan.window.kind,
      });
      let sawFailure = false;
      let sawUncertain = false;
      let sawPreview = false;
      let sawAccepted = false;
      for (const action of plan.actions) {
        if (action.type === "skip") {
          report.skipped += 1;
          if (action.reason === "uncertain") sawUncertain = true;
          if (action.reason === "accepted") sawAccepted = true;
          continue;
        }
        if (action.type === "mark-uncertain") {
          await prisma.emailDelivery.updateMany({
            where: { dedupeKey: action.dedupeKey, state: "SENDING" },
            data: {
              state: "UNCERTAIN",
              errorSummary: "발송 결과가 확인되지 않아 자동 재발송하지 않았습니다.",
              nextRetryAt: null,
            },
          });
          report.uncertain += 1;
          sawUncertain = true;
          continue;
        }
        if (action.type === "create") {
          const result = await deliverReminder({
            visaId: visa.id,
            recipientEmail: action.recipient.email,
            recipientRole: action.recipient.role,
            kind: action.kind,
            dedupeKey: action.dedupeKey,
            now,
          });
          if (result === "accepted") {
            report.accepted += 1;
            sawAccepted = true;
          } else if (result === "previewed") {
            report.previewed += 1;
            sawPreview = true;
          } else if (result === "uncertain") {
            report.uncertain += 1;
            sawUncertain = true;
          } else if (result === "blocked") {
            report.blocked += 1;
            sawFailure = true;
          } else if (result === "failed") {
            report.failed += 1;
            sawFailure = true;
          } else report.skipped += 1;
          continue;
        }
        const existingDelivery = existing.find(
          (delivery) => delivery.recipientEmail.toLowerCase() === action.email.toLowerCase() && delivery.dedupeKey === action.dedupeKey,
        );
        const result = await deliverReminder({
          visaId: visa.id,
          recipientEmail: action.email,
          recipientRole: existingDelivery?.recipientRole ?? "CUSTOMER",
          kind: action.kind,
          dedupeKey: action.dedupeKey,
          existingDeliveryId: existingDelivery?.id,
          now,
        });
        if (result === "accepted") {
          report.accepted += 1;
          sawAccepted = true;
        } else if (result === "previewed") {
          report.previewed += 1;
          sawPreview = true;
        } else if (result === "uncertain") {
          report.uncertain += 1;
          sawUncertain = true;
        } else if (result === "failed" || result === "blocked") {
          report.failed += 1;
          sawFailure = true;
        } else report.skipped += 1;
      }
      await prisma.emailDelivery.updateMany({
        where: {
          visaRecordId: visa.id,
          jobId: null,
          createdAt: { gte: dayStart },
          kind: { in: ["SCHEDULED", "CATCHUP"] },
          expiresOn: dateToUtcNoon(plan.window.expiresOn),
          state: { not: "CANCELLED" },
        },
        data: { jobId: job.id },
      });
      const state = sawUncertain || sawPreview || plan.missingCustomerRecipient
        ? "NEEDS_REVIEW"
        : sawFailure && sawAccepted
          ? "PARTIAL"
          : sawFailure
            ? "FAILED"
            : "COMPLETED";
      await prisma.notificationJob.update({
        where: { id: job.id },
        data: {
          state,
          lastError: sawPreview
            ? "미리보기만 저장했습니다. 실제 발송 성공으로 기록하지 않았습니다."
            : plan.missingCustomerRecipient
              ? "고객 수신 이메일이 없습니다."
              : null,
        },
      });
    }
    return report;
  } finally {
    await releaseLock(owner);
  }
}
