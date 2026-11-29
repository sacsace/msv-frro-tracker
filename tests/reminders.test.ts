import { describe, expect, it } from "vitest";
import { isCompletedCase, isVisaReminderEnabled, summarizeCases } from "@/lib/domain/cases";
import { planVisaReminder, reminderWindow, shouldCancelUnsent } from "@/lib/domain/reminders";

const base = {
  visaId: "visa-1",
  today: "2026-04-01",
  nowMs: Date.parse("2026-04-01T03:30:00.000Z"),
  previewMode: false,
  companyActive: true,
  companyNotificationsEnabled: true,
  isCurrent: true,
  notificationsEnabled: true,
  expiresOn: "2026-05-16",
  companyEmails: ["ops@client.example"],
  overrideEmails: [],
  msvOwnerEmail: "owner@msv.example",
  defaultMsvEmail: "desk@msv.example",
  existing: [],
};

describe("visa reminder window", () => {
  it("sends the scheduled notice exactly 45 days before expiry", () => {
    const window = reminderWindow({
      today: "2026-04-01",
      companyActive: true,
      isCurrent: true,
      notificationsEnabled: true,
      expiresOn: "2026-05-16",
    });
    expect(window).toMatchObject({ phase: "due", kind: "SCHEDULED", daysRemaining: 45, scheduledFor: "2026-04-01" });
  });

  it("waits until the reminder date", () => {
    expect(
      reminderWindow({
        today: "2026-03-31",
        companyActive: true,
        isCurrent: true,
        notificationsEnabled: true,
        expiresOn: "2026-05-16",
      }).phase,
    ).toBe("inactive");
  });

  it("uses a catch-up notice inside the 45-day window and after a missed run", () => {
    const registeredLate = reminderWindow({
      today: "2026-04-20",
      companyActive: true,
      isCurrent: true,
      notificationsEnabled: true,
      expiresOn: "2026-05-16",
    });
    expect(registeredLate).toMatchObject({ phase: "due", kind: "CATCHUP", daysRemaining: 26 });
  });

  it("does not send a 45-day notice after expiry, including the Kolkata date boundary", () => {
    expect(
      reminderWindow({
        today: "2026-05-17",
        companyActive: true,
        isCurrent: true,
        notificationsEnabled: true,
        expiresOn: "2026-05-16",
      }),
    ).toMatchObject({ phase: "inactive", reason: "expired" });
    expect(
      reminderWindow({
        today: "2026-05-16",
        companyActive: true,
        isCurrent: true,
        notificationsEnabled: true,
        expiresOn: "2026-05-16",
      }),
    ).toMatchObject({ phase: "due", kind: "CATCHUP", daysRemaining: 0 });
  });

  it("handles the leap-day and year-end reminder dates", () => {
    expect(
      reminderWindow({
        today: "2024-01-16",
        companyActive: true,
        isCurrent: true,
        notificationsEnabled: true,
        expiresOn: "2024-03-01",
      }),
    ).toMatchObject({ phase: "due", kind: "SCHEDULED", scheduledFor: "2024-01-16" });
    expect(
      reminderWindow({
        today: "2025-11-26",
        companyActive: true,
        isCurrent: true,
        notificationsEnabled: true,
        expiresOn: "2026-01-10",
      }),
    ).toMatchObject({ phase: "due", kind: "SCHEDULED", scheduledFor: "2025-11-26" });
  });
});

describe("reminder delivery plan", () => {
  it("sends one message per recipient and keeps a completed application eligible", () => {
    const plan = planVisaReminder(base);
    expect(plan.actions.map((action) => action.type)).toEqual(["create", "create"]);
    expect(isVisaReminderEnabled({
      isCurrent: true,
      notificationsEnabled: true,
      companyActive: true,
      expiresOn: "2026-05-16",
    })).toBe(true);
    expect(isCompletedCase({ stage: "COMPLETED", status: "ON_TRACK" })).toBe(true);
  });

  it("does not send a second notice for the same visa, recipient, and India date", () => {
    const first = planVisaReminder(base);
    const created = first.actions.flatMap((action) =>
      action.type === "create"
        ? [{
            email: action.recipient.email,
            state: "ACCEPTED" as const,
            expiresOn: "2026-05-16",
            kind: action.kind,
            attemptCount: 1,
            nextRetryAtMs: null,
            updatedAtMs: base.nowMs,
          }]
        : [],
    );
    const second = planVisaReminder({ ...base, existing: created });
    expect(second.actions.every((action) => action.type === "skip")).toBe(true);
  });

  it("plans new notices for the next India date even after a prior delivery", () => {
    const first = planVisaReminder(base);
    const sent = Date.parse("2026-04-01T18:20:00Z");
    const second = planVisaReminder({
      ...base,
      today: "2026-04-02",
      nowMs: Date.parse("2026-04-01T18:40:00Z"),
      existing: first.actions.flatMap((action) => action.type === "create" ? [{
        email: action.recipient.email,
        state: "ACCEPTED" as const,
        expiresOn: base.expiresOn,
        kind: action.kind,
        dedupeKey: action.dedupeKey,
        attemptCount: 1,
        nextRetryAtMs: null,
        acceptedAtMs: sent,
        updatedAtMs: sent,
      }] : []),
    });
    expect(second.actions).toHaveLength(2);
    expect(second.actions.every((action) => action.type === "create" && action.dedupeKey.includes(":2026-04-02:"))).toBe(true);
  });

  it("suppresses scheduled notices while a related application is in progress", () => {
    expect(planVisaReminder({ ...base, hasActiveRenewal: true })).toMatchObject({
      window: { phase: "inactive", reason: "in_progress" },
      actions: [],
    });
  });

  it("retries a failed recipient without sending another accepted recipient", () => {
    const plan = planVisaReminder({
      ...base,
      existing: [
        {
          email: "ops@client.example",
          state: "FAILED",
          expiresOn: "2026-05-16",
          kind: "SCHEDULED",
          attemptCount: 1,
          nextRetryAtMs: base.nowMs - 1,
          updatedAtMs: base.nowMs - 60_000,
        },
        {
          email: "owner@msv.example",
          state: "ACCEPTED",
          expiresOn: "2026-05-16",
          kind: "SCHEDULED",
          attemptCount: 1,
          nextRetryAtMs: null,
          updatedAtMs: base.nowMs,
        },
      ],
    });
    expect(plan.actions.map((action) => action.type)).toEqual(["retry", "skip"]);
  });

  it("does not automatically resend an uncertain provider result", () => {
    const plan = planVisaReminder({
      ...base,
      existing: [
        {
          email: "ops@client.example",
          state: "UNCERTAIN",
          expiresOn: "2026-05-16",
          kind: "SCHEDULED",
          attemptCount: 1,
          nextRetryAtMs: null,
          updatedAtMs: base.nowMs,
        },
      ],
    });
    expect(plan.actions[0]).toMatchObject({ type: "skip", reason: "uncertain" });
  });

  it("sends for real after a preview once the provider is configured", () => {
    const existing = [{
      email: "ops@client.example",
      state: "PREVIEWED" as const,
      expiresOn: "2026-05-16",
      kind: "SCHEDULED" as const,
      attemptCount: 1,
      nextRetryAtMs: null,
      updatedAtMs: base.nowMs,
    }];
    expect(planVisaReminder({ ...base, previewMode: true, existing, msvOwnerEmail: null, defaultMsvEmail: null }).actions[0]?.type).toBe("skip");
    expect(planVisaReminder({ ...base, previewMode: false, existing, msvOwnerEmail: null, defaultMsvEmail: null }).actions[0]?.type).toBe("promote-preview");
  });

  it("flags a missing customer recipient and still plans the MSV message", () => {
    const plan = planVisaReminder({ ...base, companyEmails: [], overrideEmails: ["not-an-email"] });
    expect(plan.missingCustomerRecipient).toBe(true);
    expect(plan.invalidEmails).toEqual(["not-an-email"]);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0]).toMatchObject({ type: "create" });
  });

  it("replaces company recipients with the applicant override and removes duplicates", () => {
    const plan = planVisaReminder({
      ...base,
      companyEmails: ["ops@client.example"],
      overrideEmails: ["Owner@msv.example", "person@client.example"],
      msvOwnerEmail: "owner@msv.example",
    });
    const created = plan.actions.filter((action) => action.type === "create");
    expect(created.map((action) => (action.type === "create" ? action.recipient.email : ""))).toEqual([
      "Owner@msv.example",
      "person@client.example",
    ]);
    expect(created.every((action) => action.type === "create" && action.recipient.role === "CUSTOMER")).toBe(true);
  });

  it("stops when notifications are disabled and cancels an old expiry", () => {
    expect(planVisaReminder({ ...base, notificationsEnabled: false }).actions).toEqual([]);
    expect(shouldCancelUnsent({
      deliveryExpiresOn: "2026-05-16",
      currentExpiresOn: "2026-08-01",
      isCurrent: true,
      notificationsEnabled: true,
      companyActive: true,
    })).toBe(true);
    expect(shouldCancelUnsent({
      deliveryExpiresOn: "2026-05-16",
      currentExpiresOn: "2026-05-16",
      isCurrent: false,
      notificationsEnabled: true,
      companyActive: true,
    })).toBe(true);
  });

  it("does not count rejected or cancelled work as completed", () => {
    expect(summarizeCases([
      { stage: "COMPLETED", status: "ON_TRACK" },
      { stage: "COMPLETED", status: "REJECTED" },
      { stage: "FRRO_REVIEW", status: "CANCELLED" },
      { stage: "FRRO_REVIEW", status: "CUSTOMER_ACTION_REQUIRED" },
    ])).toEqual({ total: 4, inProgress: 1, customerAction: 1, completed: 1 });
  });
});
