import { daysBetween, kolkataToday, reminderDate } from "@/lib/domain/dates";
import { resolveRecipients, type Recipient } from "@/lib/domain/recipients";

export const MAX_EMAIL_ATTEMPTS = 5;
export const STALE_SENDING_MS = 10 * 60 * 1000;

const RETRY_DELAYS_MS = [15, 60, 240, 720].map((minutes) => minutes * 60 * 1000);

export type OperationalKind = "SCHEDULED" | "CATCHUP";
export type NotificationKind = OperationalKind | "TEST" | "MANUAL";
export type DeliveryState =
  | "PENDING"
  | "SENDING"
  | "ACCEPTED"
  | "FAILED"
  | "UNCERTAIN"
  | "PREVIEWED"
  | "CANCELLED";

export type ReminderWindow =
  | {
      phase: "due";
      kind: OperationalKind;
      daysRemaining: number;
      scheduledFor: string;
      expiresOn: string;
    }
  | {
      phase: "inactive";
      reason:
        | "company_inactive"
        | "not_current"
        | "notifications_disabled"
        | "no_expiry"
        | "not_yet"
        | "expired"
        | "in_progress";
      expiresOn: string | null;
      scheduledFor: string | null;
    };

export function reminderWindow(input: {
  today: string;
  companyActive: boolean;
  isCurrent: boolean;
  notificationsEnabled: boolean;
  expiresOn: string | null;
}): ReminderWindow {
  if (!input.companyActive) {
    return { phase: "inactive", reason: "company_inactive", expiresOn: input.expiresOn, scheduledFor: null };
  }
  if (!input.isCurrent) {
    return { phase: "inactive", reason: "not_current", expiresOn: input.expiresOn, scheduledFor: null };
  }
  if (!input.notificationsEnabled) {
    return {
      phase: "inactive",
      reason: "notifications_disabled",
      expiresOn: input.expiresOn,
      scheduledFor: null,
    };
  }
  if (!input.expiresOn) {
    return { phase: "inactive", reason: "no_expiry", expiresOn: null, scheduledFor: null };
  }
  const scheduledFor = reminderDate(input.expiresOn);
  const daysRemaining = daysBetween(input.today, input.expiresOn);
  if (daysRemaining < 0) {
    return { phase: "inactive", reason: "expired", expiresOn: input.expiresOn, scheduledFor };
  }
  if (input.today < scheduledFor) {
    return { phase: "inactive", reason: "not_yet", expiresOn: input.expiresOn, scheduledFor };
  }
  return {
    phase: "due",
    kind: input.today === scheduledFor ? "SCHEDULED" : "CATCHUP",
    daysRemaining,
    scheduledFor,
    expiresOn: input.expiresOn,
  };
}

export function operationalDedupeKey(visaId: string, expiresOn: string, email: string, today: string): string {
  return `expiry:${visaId}:${expiresOn}:${today}:${email.trim().toLowerCase()}`;
}

export function nextRetryDelayMs(attemptCount: number): number | null {
  if (attemptCount < 1 || attemptCount >= MAX_EMAIL_ATTEMPTS) return null;
  return RETRY_DELAYS_MS[attemptCount - 1] ?? null;
}

export type ExistingOperationalDelivery = {
  email: string;
  state: DeliveryState;
  expiresOn: string;
  kind: NotificationKind;
  attemptCount: number;
  nextRetryAtMs: number | null;
  updatedAtMs: number;
  createdAtMs?: number;
  acceptedAtMs?: number;
  dedupeKey?: string | null;
};

export type PlanAction =
  | { type: "create"; recipient: Recipient; kind: OperationalKind; dedupeKey: string }
  | { type: "retry"; email: string; kind: OperationalKind; dedupeKey: string }
  | { type: "promote-preview"; email: string; kind: OperationalKind; dedupeKey: string }
  | { type: "mark-uncertain"; email: string; dedupeKey: string }
  | { type: "skip"; email: string; reason: "accepted" | "uncertain" | "waiting" | "in-flight" | "exhausted" };

export function shouldCancelUnsent(input: {
  deliveryExpiresOn: string;
  currentExpiresOn: string | null;
  isCurrent: boolean;
  notificationsEnabled: boolean;
  companyActive: boolean;
}): boolean {
  if (!input.companyActive || !input.isCurrent || !input.notificationsEnabled) return true;
  if (!input.currentExpiresOn) return true;
  return input.deliveryExpiresOn !== input.currentExpiresOn;
}

export function planVisaReminder(input: {
  visaId: string;
  today: string;
  nowMs: number;
  previewMode: boolean;
  companyActive: boolean;
  companyNotificationsEnabled: boolean;
  isCurrent: boolean;
  notificationsEnabled: boolean;
  expiresOn: string | null;
  companyEmails: string[];
  overrideEmails: string[];
  msvOwnerEmail: string | null;
  defaultMsvEmail: string | null;
  existing: ExistingOperationalDelivery[];
  hasActiveRenewal?: boolean;
}): {
  window: ReminderWindow;
  actions: PlanAction[];
  missingCustomerRecipient: boolean;
  invalidEmails: string[];
} {
  const window = reminderWindow({
    today: input.today,
    companyActive: input.companyActive,
    isCurrent: input.isCurrent,
    notificationsEnabled: input.notificationsEnabled,
    expiresOn: input.expiresOn,
  });
  if (window.phase === "due" && input.hasActiveRenewal) {
    return {
      window: { ...window, phase: "inactive", reason: "in_progress" },
      actions: [],
      missingCustomerRecipient: false,
      invalidEmails: [],
    };
  }
  const recipients = resolveRecipients({
    companyNotificationsEnabled: input.companyNotificationsEnabled,
    companyEmails: input.companyEmails,
    overrideEmails: input.overrideEmails,
    msvOwnerEmail: input.msvOwnerEmail,
    defaultMsvEmail: input.defaultMsvEmail,
  });

  if (window.phase !== "due") {
    return {
      window,
      actions: [],
      missingCustomerRecipient: false,
      invalidEmails: recipients.invalid,
    };
  }

  const relevant = input.existing.filter(
    (delivery) =>
      (delivery.kind === "SCHEDULED" || delivery.kind === "CATCHUP") &&
      delivery.expiresOn === window.expiresOn &&
      kolkataToday(new Date(delivery.acceptedAtMs ?? delivery.createdAtMs ?? delivery.updatedAtMs)) === input.today,
  );
  const byEmail = new Map<string, ExistingOperationalDelivery>();
  for (const delivery of relevant) {
    const email = delivery.email.toLowerCase();
    const previous = byEmail.get(email);
    if (!previous || delivery.state === "ACCEPTED" ||
      (previous.state !== "ACCEPTED" && delivery.updatedAtMs > previous.updatedAtMs)) {
      byEmail.set(email, delivery);
    }
  }
  const actions: PlanAction[] = [];
  const everyone = [...recipients.customers, ...recipients.msv];

  for (const recipient of everyone) {
    const key = recipient.email.toLowerCase();
    const existing = byEmail.get(key);
    const dedupeKey = (existing?.state !== "CANCELLED" ? existing?.dedupeKey : null) ??
      operationalDedupeKey(input.visaId, window.expiresOn, recipient.email, input.today);
    if (!existing || existing.state === "CANCELLED") {
      actions.push({ type: "create", recipient, kind: window.kind, dedupeKey });
      continue;
    }
    if (existing.state === "ACCEPTED") {
      actions.push({ type: "skip", email: recipient.email, reason: "accepted" });
      continue;
    }
    if (existing.state === "UNCERTAIN") {
      actions.push({ type: "skip", email: recipient.email, reason: "uncertain" });
      continue;
    }
    if (existing.state === "PREVIEWED") {
      if (input.previewMode) {
        actions.push({ type: "skip", email: recipient.email, reason: "waiting" });
      } else {
        actions.push({ type: "promote-preview", email: recipient.email, kind: window.kind, dedupeKey });
      }
      continue;
    }
    if (existing.state === "SENDING") {
      if (input.nowMs - existing.updatedAtMs >= STALE_SENDING_MS) {
        actions.push({ type: "mark-uncertain", email: recipient.email, dedupeKey });
      } else {
        actions.push({ type: "skip", email: recipient.email, reason: "in-flight" });
      }
      continue;
    }
    if (existing.state === "FAILED" || existing.state === "PENDING") {
      if (existing.attemptCount >= MAX_EMAIL_ATTEMPTS) {
        actions.push({ type: "skip", email: recipient.email, reason: "exhausted" });
        continue;
      }
      if (existing.nextRetryAtMs !== null && existing.nextRetryAtMs > input.nowMs) {
        actions.push({ type: "skip", email: recipient.email, reason: "waiting" });
        continue;
      }
      actions.push({ type: "retry", email: recipient.email, kind: window.kind, dedupeKey });
    }
  }

  return {
    window,
    actions,
    missingCustomerRecipient: recipients.missingCustomerRecipient,
    invalidEmails: recipients.invalid,
  };
}

export type ProviderOutcome = "accepted" | "failed" | "uncertain";

export function classifyProviderResponse(input: {
  timedOut?: boolean;
  networkError?: boolean;
  httpStatus?: number;
  providerMessageId?: string | null;
}): ProviderOutcome {
  if (input.timedOut || input.networkError) return "uncertain";
  if (input.httpStatus === undefined) return "uncertain";
  if (input.httpStatus >= 200 && input.httpStatus < 300) {
    return input.providerMessageId ? "accepted" : "uncertain";
  }
  if (input.httpStatus === 408 || input.httpStatus === 409 || input.httpStatus === 429) {
    return "failed";
  }
  if (input.httpStatus >= 500) return "failed";
  if (input.httpStatus >= 400) return "failed";
  return "uncertain";
}
