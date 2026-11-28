import { describe, expect, it } from "vitest";
import { canCustomerReadVersion, companyAccessChangePlan, toCustomerApplication } from "@/lib/domain/access";
import type { CustomerApplicationInput } from "@/lib/domain/access";
import { buildReminderContent } from "@/lib/domain/email-template";
import { inspectUpload } from "@/lib/domain/files";
import { loginBlocked } from "@/lib/domain/rate-limit";
import { classifyProviderResponse, nextRetryDelayMs } from "@/lib/domain/reminders";

const application: CustomerApplicationInput = {
  id: "app-1",
  companyId: "company-a",
  companyName: "한빛전자 인도법인",
  applicantName: "홍길동",
  nationality: "대한민국",
  serviceType: "FRRO_REGISTRATION",
  frroOffice: "FRRO Delhi",
  applicationNumber: null,
  receivedOn: null,
  visaType: "Employment",
  visaExpiresOn: "2026-05-16",
  msvOwnerName: "MSV Officer",
  stage: "FRRO_REVIEW",
  status: "CUSTOMER_ACTION_REQUIRED",
  nextAction: "사진 제출",
  nextActionParty: "CUSTOMER",
  nextActionDueOn: "2026-04-08",
  expectedCompletionOn: null,
  updatedAt: "2026-04-01T00:00:00.000Z",
  isVisibleToCustomer: true,
  isArchived: false,
  events: [
    {
      id: "event-public",
      occurredAt: "2026-04-01T00:00:00.000Z",
      title: "공개 이력",
      body: "고객 안내",
      stage: "FRRO_REVIEW",
      isCustomerVisible: true,
    },
    {
      id: "event-private",
      occurredAt: "2026-04-01T01:00:00.000Z",
      title: "내부 이력",
      body: "내부 확인",
      stage: "FRRO_REVIEW",
      isCustomerVisible: false,
    },
  ],
  documents: [
    {
      id: "doc-1",
      title: "신청서",
      category: "PREPARATION",
      description: null,
      versions: [
        {
          id: "old",
          versionNumber: 1,
          fileName: "old.pdf",
          mimeType: "application/pdf",
          uploadedAt: "2026-03-01T00:00:00.000Z",
          submittedOn: null,
          isCustomerVisible: true,
          canPreview: true,
        },
        {
          id: "hidden",
          versionNumber: 2,
          fileName: "secret.pdf",
          mimeType: "application/pdf",
          uploadedAt: "2026-03-02T00:00:00.000Z",
          submittedOn: null,
          isCustomerVisible: false,
          canPreview: true,
        },
      ],
    },
  ],
  internalNotes: [{ id: "note-1", body: "내부 메모" }],
};

describe("customer access", () => {
  it("hides another company, internal notes, and private files", () => {
    expect(toCustomerApplication(application, "company-b")).toBeNull();
    const view = toCustomerApplication(application, "company-a");
    expect(view?.events.map((event) => event.id)).toEqual(["event-public"]);
    expect(view?.documents.map((document) => document.versionId)).toEqual(["old"]);
    expect(JSON.stringify(view)).not.toContain("내부 메모");
    expect(JSON.stringify(view)).not.toContain("secret.pdf");
    expect(toCustomerApplication({ ...application, isArchived: true }, "company-a")).toBeNull();
  });

  it("checks file permission on the server-side attributes", () => {
    expect(canCustomerReadVersion({
      sessionCompanyId: "company-a",
      companyId: "company-a",
      applicationVisible: true,
      applicationArchived: false,
      versionVisible: false,
    })).toBe(false);
    expect(canCustomerReadVersion({
      sessionCompanyId: "company-a",
      companyId: "company-b",
      applicationVisible: true,
      applicationArchived: false,
      versionVisible: true,
    })).toBe(false);
  });

  it("revokes customer sessions when the shared password changes or access is disabled", () => {
    expect(companyAccessChangePlan({ nextActive: true, passwordUpdated: true }).revokeCustomerSessions).toBe(true);
    expect(companyAccessChangePlan({ nextActive: false, passwordUpdated: false }).revokeCustomerSessions).toBe(true);
    expect(companyAccessChangePlan({ nextActive: true, passwordUpdated: false }).revokeCustomerSessions).toBe(false);
  });
});

describe("files, login limits, and email content", () => {
  it("accepts matching file signatures and rejects disguised files", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
    expect(inspectUpload({ fileName: "form.pdf", bytes: pdf, maxBytes: 20 })).toMatchObject({
      ok: true,
      mimeType: "application/pdf",
      canPreview: true,
    });
    expect(inspectUpload({ fileName: "photo.jpg.exe", bytes: pdf, maxBytes: 20 }).ok).toBe(false);
    expect(inspectUpload({ fileName: "photo.jpg", bytes: pdf, maxBytes: 20 })).toMatchObject({ ok: false, reason: "content" });
    expect(inspectUpload({ fileName: "big.pdf", bytes: pdf, maxBytes: 4 })).toMatchObject({ ok: false, reason: "size" });
  });

  it("locks repeated login attempts without counting older attempts", () => {
    const now = 1_000_000;
    const attempts = Array.from({ length: 5 }, () => ({
      subject: "company-a",
      ipAddress: "10.0.0.8",
      createdAtMs: now - 60_000,
    }));
    expect(loginBlocked({ subject: "company-a", ipAddress: "10.0.0.8", nowMs: now, attempts }).blocked).toBe(true);
    expect(loginBlocked({
      subject: "company-a",
      ipAddress: "10.0.0.8",
      nowMs: now,
      attempts: attempts.map((attempt) => ({ ...attempt, createdAtMs: now - 16 * 60 * 1000 })),
    }).blocked).toBe(false);
  });

  it("backs off and does not treat an unclear provider response as success", () => {
    expect(nextRetryDelayMs(1)).toBe(15 * 60 * 1000);
    expect(nextRetryDelayMs(2)).toBe(60 * 60 * 1000);
    expect(nextRetryDelayMs(4)).toBe(12 * 60 * 60 * 1000);
    expect(nextRetryDelayMs(5)).toBeNull();
    expect(classifyProviderResponse({ httpStatus: 200, providerMessageId: "msg_1" })).toBe("accepted");
    expect(classifyProviderResponse({ httpStatus: 200, providerMessageId: null })).toBe("uncertain");
    expect(classifyProviderResponse({ timedOut: true, httpStatus: 200, providerMessageId: "msg_1" })).toBe("uncertain");
    expect(classifyProviderResponse({ httpStatus: 500 })).toBe("failed");
  });

  it("renders Korean and English notices with the actual days left and no secrets", () => {
    const content = buildReminderContent({
      locale: "ko",
      kind: "CATCHUP",
      companyName: "한빛 <전자>",
      applicantName: "홍길동",
      visaType: "Employment",
      expiresOnLabel: "2026-05-06",
      daysRemaining: 10,
      msvContactName: "담당자",
      msvContactEmail: "owner@msv.example",
      loginUrl: "https://frro.mvsystem.in",
    });
    expect(content.subject).toContain("10일 전");
    expect(content.text).toContain("사전 안내");
    expect(content.text).toContain("법정 신청 기한");
    expect(content.html).toContain("한빛 &lt;전자&gt;");
    expect(content.html).not.toContain("password");
    expect(content.text).not.toContain("여권번호");

    const english = buildReminderContent({
      locale: "en",
      kind: "SCHEDULED",
      companyName: "Hanbit",
      applicantName: "Hong Gil-dong",
      visaType: null,
      expiresOnLabel: "16 May 2026",
      daysRemaining: 45,
      msvContactName: null,
      msvContactEmail: "desk@msv.example",
      loginUrl: "https://frro.mvsystem.in",
    });
    expect(english.subject).toContain("45 days remaining");
    expect(english.text).toContain("does not decide whether an extension is available");
    expect(english.text).toContain("https://frro.mvsystem.in");
  });
});
