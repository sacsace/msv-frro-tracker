import "dotenv/config";
import { addDays, dateToUtcNoon, kolkataToday } from "../src/lib/domain/dates";
import { ensureRootAdmin } from "../src/lib/ensure-root";
import { hashPassword } from "../src/lib/password";
import { getPrisma } from "../src/lib/prisma";
import { putPrivateObject } from "../src/lib/storage";

const DEMO_COMPANIES = ["한빛전자 인도법인", "푸른물류 인도지사", "비활성 샘플 회사"] as const;

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.SEED_CONFIRM !== "local") {
    throw new Error("Demo seed is local only. Set SEED_CONFIRM=local and do not run it in production.");
  }
  const password = process.env.SEED_COMPANY_PASSWORD?.trim() ?? "";
  if (password.length < 10) throw new Error("Set SEED_COMPANY_PASSWORD to at least 10 characters.");

  await ensureRootAdmin();
  const prisma = getPrisma();
  const existing = await prisma.company.findMany({
    where: { publicName: { in: [...DEMO_COMPANIES] } },
    select: { id: true },
  });
  const ids = existing.map((company) => company.id);
  if (ids.length > 0) {
    await prisma.application.deleteMany({ where: { companyId: { in: ids } } });
    await prisma.applicant.deleteMany({ where: { companyId: { in: ids } } });
    await prisma.company.deleteMany({ where: { id: { in: ids } } });
  }

  const passwordHash = await hashPassword(password);
  const today = kolkataToday(new Date());
  const hanbit = await prisma.company.create({
    data: {
      publicName: "한빛전자 인도법인",
      passwordHash,
      isActive: true,
      notificationLocale: "ko",
      notificationsEnabled: true,
      contacts: {
        create: [
          { name: "이민정", email: "lee@hanbit.example", isNotificationRecipient: true },
          { name: "박서연", email: "park@hanbit.example", isNotificationRecipient: true },
        ],
      },
    },
  });
  const pureun = await prisma.company.create({
    data: {
      publicName: "푸른물류 인도지사",
      passwordHash,
      isActive: true,
      notificationLocale: "en",
      notificationsEnabled: true,
      contacts: {
        create: [{ name: "Desk", email: "desk@pureun.example", isNotificationRecipient: false }],
      },
    },
  });
  await prisma.company.create({
    data: {
      publicName: "비활성 샘플 회사",
      passwordHash,
      isActive: false,
      notificationLocale: "ko",
      notificationsEnabled: false,
    },
  });

  const hong = await prisma.applicant.create({
    data: {
      companyId: hanbit.id,
      listNo: "1",
      fullName: "홍길동",
      englishName: "Hong Gildong",
      nationality: "대한민국",
      rosterNote: "FRRO 발급 완료",
      visas: {
        create: {
          visaType: "Employment Visa (E2)",
          expiresOn: dateToUtcNoon(addDays(today, 45)),
          frroValidFrom: dateToUtcNoon(addDays(today, -320)),
          frroValidTo: dateToUtcNoon(addDays(today, 45)),
          isCurrent: true,
          notificationsEnabled: true,
        },
      },
    },
    include: { visas: true },
  });
  const kim = await prisma.applicant.create({
    data: {
      companyId: hanbit.id,
      listNo: "2",
      fullName: "김민수",
      englishName: "Kim Minsoo",
      nationality: "대한민국",
      rosterNote: "FRRO 신청 완료",
      overrideNotificationEmails: ["minsu@hanbit.example"],
      visas: {
        create: [
          {
            visaType: "Business Visa",
            expiresOn: dateToUtcNoon(addDays(today, -400)),
            isCurrent: false,
            notificationsEnabled: false,
            endedAt: new Date(),
          },
          {
            visaType: "Employment Visa (E2)",
            expiresOn: dateToUtcNoon(addDays(today, 12)),
            frroValidFrom: dateToUtcNoon(addDays(today, -20)),
            frroValidTo: dateToUtcNoon(addDays(today, 345)),
            isCurrent: true,
            notificationsEnabled: true,
          },
        ],
      },
    },
    include: { visas: true },
  });
  await prisma.applicant.create({
    data: {
      companyId: hanbit.id,
      listNo: "2.1",
      fullName: "이서연",
      englishName: "Lee Seoyeon",
      nationality: "대한민국",
      rosterNote: "동반 가족",
      visas: {
        create: {
          visaType: "Employment Dependent Visa (E-2X)",
          expiresOn: dateToUtcNoon(addDays(today, 12)),
          frroValidFrom: dateToUtcNoon(addDays(today, -20)),
          frroValidTo: dateToUtcNoon(addDays(today, 345)),
          isCurrent: true,
          notificationsEnabled: true,
        },
      },
    },
  });
  const sarah = await prisma.applicant.create({
    data: {
      companyId: hanbit.id,
      listNo: "3",
      fullName: "사라 김",
      englishName: "Sarah Kim",
      nationality: "대한민국",
      rosterNote: "비자 만료 후 보류",
      visas: {
        create: {
          visaType: "Foreign Student Visa (F)",
          expiresOn: dateToUtcNoon(addDays(today, -2)),
          frroValidFrom: null,
          frroValidTo: null,
          isCurrent: true,
          notificationsEnabled: true,
        },
      },
    },
    include: { visas: true },
  });
  const arun = await prisma.applicant.create({
    data: {
      companyId: pureun.id,
      listNo: "1",
      fullName: "아룬 파텔",
      englishName: "Arun Patel",
      nationality: "India",
      rosterNote: "출국 허가 준비",
      visas: {
        create: {
          visaType: "Employment Visa (E2)",
          expiresOn: dateToUtcNoon(addDays(today, 180)),
          frroValidFrom: dateToUtcNoon(addDays(today, -100)),
          frroValidTo: dateToUtcNoon(addDays(today, 180)),
          isCurrent: true,
          notificationsEnabled: true,
        },
      },
    },
    include: { visas: true },
  });

  const hongVisa = hong.visas[0];
  const kimCurrent = kim.visas.find((visa) => visa.isCurrent);
  const sarahVisa = sarah.visas[0];
  const arunVisa = arun.visas[0];
  if (!hongVisa || !kimCurrent || !sarahVisa || !arunVisa) throw new Error("Demo visas were not created");

  const hongCase = await prisma.application.create({
    data: {
      companyId: hanbit.id,
      applicantId: hong.id,
      visaRecordId: hongVisa.id,
      serviceType: "FRRO_REGISTRATION",
      frroOffice: "FRRO Delhi",
      stage: "FRRO_REVIEW",
      status: "CUSTOMER_ACTION_REQUIRED",
      nextAction: "추가 사진을 준비해 주세요.",
      nextActionParty: "CUSTOMER",
      nextActionDueOn: dateToUtcNoon(addDays(today, 7)),
      expectedCompletionOn: dateToUtcNoon(addDays(today, 30)),
      isVisibleToCustomer: true,
      events: {
        create: [
          {
            occurredAt: new Date(),
            title: "추가 사진 요청",
            body: "FRRO 심사 중 사진 보완이 필요합니다. 업로드만으로 제출 완료된 것은 아닙니다.",
            kind: "STATUS_CHANGE",
            stage: "FRRO_REVIEW",
            toStage: "FRRO_REVIEW",
            toStatus: "CUSTOMER_ACTION_REQUIRED",
            isCustomerVisible: true,
          },
          {
            occurredAt: new Date(),
            title: "내부 확인",
            body: "고객에게 보이지 않는 진행 메모입니다.",
            kind: "UPDATE",
            isCustomerVisible: false,
          },
        ],
      },
    },
  });

  const admin = await prisma.adminUser.findFirst({ select: { id: true } });
  if (admin) {
    await prisma.internalNote.create({
      data: {
        applicationId: hongCase.id,
        body: "고객 공개 화면에는 이 메모가 나오면 안 됩니다.",
        createdByAdminId: admin.id,
      },
    });
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n");
    const publicKey = `companies/${hanbit.id}/applications/${hongCase.id}/documents/seed/v1/public.pdf`;
    const privateKey = `companies/${hanbit.id}/applications/${hongCase.id}/documents/seed/v2/private.pdf`;
    await putPrivateObject({ key: publicKey, body: pdf, contentType: "application/pdf" });
    await putPrivateObject({ key: privateKey, body: pdf, contentType: "application/pdf" });
    await prisma.document.create({
      data: {
        applicationId: hongCase.id,
        title: "사진 안내",
        category: "FRRO_REQUEST",
        description: "공개된 안내 서류입니다.",
        versions: {
          create: [
            {
              versionNumber: 1,
              storageKey: publicKey,
              originalFileName: "photo-guide.pdf",
              mimeType: "application/pdf",
              sizeBytes: pdf.byteLength,
              isCustomerVisible: true,
              isLatest: false,
              uploadedByAdminId: admin.id,
            },
            {
              versionNumber: 2,
              storageKey: privateKey,
              originalFileName: "internal-photo-note.pdf",
              mimeType: "application/pdf",
              sizeBytes: pdf.byteLength,
              isCustomerVisible: false,
              isLatest: true,
              uploadedByAdminId: admin.id,
            },
          ],
        },
      },
    });
  }

  await prisma.application.create({
    data: {
      companyId: hanbit.id,
      applicantId: kim.id,
      visaRecordId: kimCurrent.id,
      serviceType: "VISA_EXTENSION",
      stage: "COMPLETED",
      status: "ON_TRACK",
      isVisibleToCustomer: true,
      frroOffice: "FRRO Bengaluru",
      applicationNumber: "DEMO-EXT-001",
      receivedOn: dateToUtcNoon(addDays(today, -20)),
    },
  });
  await prisma.application.create({
    data: {
      companyId: hanbit.id,
      applicantId: sarah.id,
      visaRecordId: sarahVisa.id,
      serviceType: "VISA_CONVERSION",
      stage: "APPLICATION_RECEIVED",
      status: "ON_HOLD",
      isVisibleToCustomer: true,
    },
  });
  await prisma.application.create({
    data: {
      companyId: hanbit.id,
      applicantId: hong.id,
      serviceType: "OTHER",
      stage: "DOCUMENTS_PREPARING",
      status: "ON_TRACK",
      isVisibleToCustomer: false,
      nextAction: "내부 검토",
    },
  });
  await prisma.application.create({
    data: {
      companyId: pureun.id,
      applicantId: arun.id,
      visaRecordId: arunVisa.id,
      serviceType: "EXIT_PERMIT",
      stage: "DOCUMENTS_PREPARING",
      status: "ON_TRACK",
      isVisibleToCustomer: true,
      nextAction: "Prepare the travel schedule",
      nextActionParty: "CUSTOMER",
    },
  });

  console.log("Demo companies and cases are ready. Inactive companies are not shown on the customer sign-in list.");
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]") : "seed failed";
    console.error(message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPrisma().$disconnect().catch(() => undefined);
  });
