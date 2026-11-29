"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { inspectUpload, safeStorageName } from "@/lib/domain/files";
import { kolkataLocalToUtc } from "@/lib/domain/dates";
import { writeAudit } from "@/lib/audit";
import { clientIp, maxUploadBytes } from "@/lib/env";
import type { FormState } from "@/lib/form-state";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { getPrisma } from "@/lib/prisma";
import { csrfMatches, requireAdmin } from "@/lib/session";
import { deletePrivateObject, putPrivateObject, StorageNotConfiguredError } from "@/lib/storage";
import { randomToken } from "@/lib/tokens";
import {
  applicationSchema,
  checked,
  documentMetaSchema,
  field,
  internalNoteSchema,
  additionalDocumentSchema,
  progressEventSchema,
  quickStatusSchema,
  statusChangeSchema,
} from "@/lib/validation";
import type { ActionParty, ProgressStage } from "@/lib/domain/cases";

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

function refresh(id: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/applications");
  revalidatePath("/admin/applicants");
  revalidatePath(`/admin/applications/${id}`);
  revalidatePath("/dashboard");
  revalidatePath(`/applications/${id}`);
}

export async function saveApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "applicationId");
  const parsed = applicationSchema.safeParse({
    companyId: field(formData, "companyId"),
    applicantId: field(formData, "applicantId"),
    visaRecordId: field(formData, "visaRecordId"),
    serviceType: field(formData, "serviceType"),
    frroOffice: field(formData, "frroOffice"),
    applicationNumber: field(formData, "applicationNumber"),
    receivedOn: field(formData, "receivedOn"),
    msvOwnerId: field(formData, "msvOwnerId"),
    nextAction: field(formData, "nextAction"),
    nextActionParty: field(formData, "nextActionParty"),
    nextActionDueOn: field(formData, "nextActionDueOn"),
    expectedCompletionOn: field(formData, "expectedCompletionOn"),
    isVisibleToCustomer: checked(formData, "isVisibleToCustomer"),
  });
  if (!parsed.success) return { error: invalid(guardResult.locale) };
  const applicant = await getPrisma().applicant.findFirst({
    where: { id: parsed.data.applicantId, companyId: parsed.data.companyId, deletedAt: null, company: { deletedAt: null } },
    include: { company: { select: { notificationLocale: true } } },
  });
  if (!applicant) return { error: invalid(guardResult.locale) };
  if (parsed.data.visaRecordId) {
    const visa = await getPrisma().visaRecord.findFirst({
      where: { id: parsed.data.visaRecordId, applicantId: applicant.id },
      select: { id: true },
    });
    if (!visa) return { error: invalid(guardResult.locale) };
  }
  const data = {
    companyId: parsed.data.companyId,
    applicantId: parsed.data.applicantId,
    visaRecordId: parsed.data.visaRecordId,
    serviceType: parsed.data.serviceType,
    frroOffice: parsed.data.frroOffice,
    applicationNumber: parsed.data.applicationNumber,
    receivedOn: parsed.data.receivedOn ? new Date(`${parsed.data.receivedOn}T00:00:00.000Z`) : null,
    msvOwnerId: parsed.data.msvOwnerId,
    nextAction: parsed.data.nextAction,
    nextActionParty: parsed.data.nextActionParty as ActionParty | null,
    nextActionDueOn: parsed.data.nextActionDueOn ? new Date(`${parsed.data.nextActionDueOn}T00:00:00.000Z`) : null,
    expectedCompletionOn: parsed.data.expectedCompletionOn
      ? new Date(`${parsed.data.expectedCompletionOn}T00:00:00.000Z`)
      : null,
    isVisibleToCustomer: parsed.data.isVisibleToCustomer,
  };
  try {
    const saved = id
      ? await getPrisma().application.update({ where: { id }, data })
      : await getPrisma().$transaction(async (tx) => {
          const created = await tx.application.create({ data });
          await tx.progressEvent.create({
            data: {
              applicationId: created.id,
              occurredAt: new Date(),
              title: applicant.company.notificationLocale === "en" ? "Application registered" : "신청 건이 등록되었습니다",
              body:
                applicant.company.notificationLocale === "en"
                  ? "MSV registered this case."
                  : "MSV가 신청 건을 등록했습니다.",
              kind: "UPDATE",
              stage: "DOCUMENTS_PREPARING",
              isCustomerVisible: parsed.data.isVisibleToCustomer,
              createdByAdminId: guardResult.session?.adminUserId,
            },
          });
          return created;
        });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: id ? "APPLICATION_UPDATE" : "APPLICATION_CREATE",
      entityType: "Application",
      entityId: saved.id,
      ipAddress: guardResult.ip,
    });
    refresh(saved.id);
    redirect(`/admin/applications/${saved.id}?notice=saved`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "신청 건을 저장하지 못했습니다.", "The application could not be saved.") };
  }
}

export async function changeApplicationStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "applicationId");
  const parsed = statusChangeSchema.safeParse({
    stage: field(formData, "stage"),
    status: field(formData, "status"),
    nextAction: field(formData, "nextAction"),
    nextActionParty: field(formData, "nextActionParty"),
    nextActionDueOn: field(formData, "nextActionDueOn"),
    expectedCompletionOn: field(formData, "expectedCompletionOn"),
    note: field(formData, "note"),
    isCustomerVisible: checked(formData, "isCustomerVisible"),
  });
  if (!parsed.success || !id) return { error: invalid(guardResult.locale) };
  const current = await getPrisma().application.findUnique({ where: { id } });
  if (!current) return { error: invalid(guardResult.locale) };
  const note = parsed.data.note || tx(guardResult.locale, "진행 정보 업데이트", "Progress information updated");
  try {
    await getPrisma().$transaction([
      getPrisma().application.update({
        where: { id },
        data: {
          stage: parsed.data.stage,
          status: parsed.data.status,
          nextAction: parsed.data.nextAction,
          nextActionParty: parsed.data.nextActionParty as ActionParty | null,
          nextActionDueOn: parsed.data.nextActionDueOn ? new Date(`${parsed.data.nextActionDueOn}T00:00:00.000Z`) : null,
          expectedCompletionOn: parsed.data.expectedCompletionOn
            ? new Date(`${parsed.data.expectedCompletionOn}T00:00:00.000Z`)
            : null,
        },
      }),
      getPrisma().progressEvent.create({
        data: {
          applicationId: id,
          occurredAt: new Date(),
          title: note.slice(0, 200),
          body: note,
          kind: "STATUS_CHANGE",
          stage: parsed.data.stage,
          fromStage: current.stage,
          toStage: parsed.data.stage,
          fromStatus: current.status,
          toStatus: parsed.data.status,
          isCustomerVisible: parsed.data.isCustomerVisible,
          createdByAdminId: guardResult.session.adminUserId,
        },
      }),
    ]);
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "APPLICATION_STATUS",
      entityType: "Application",
      entityId: id,
      ipAddress: guardResult.ip,
      metadata: {
        fromStage: current.stage,
        toStage: parsed.data.stage,
        fromStatus: current.status,
        toStatus: parsed.data.status,
      },
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "진행 상태를 변경하지 못했습니다.", "The status could not be changed.") };
  }
  refresh(id);
  redirect(`/admin/applications/${id}?notice=saved`);
}

export async function quickUpdateApplicationStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "applicationId");
  const parsed = quickStatusSchema.safeParse({
    stage: field(formData, "stage"),
    status: field(formData, "status"),
    note: field(formData, "note"),
    returnTo: field(formData, "returnTo"),
  });
  if (!parsed.success || !id) return { error: invalid(guardResult.locale) };
  const current = await getPrisma().application.findUnique({ where: { id } });
  if (!current || current.isArchived) return { error: invalid(guardResult.locale) };
  if (current.stage === parsed.data.stage && current.status === parsed.data.status && !parsed.data.note) {
    redirect(parsed.data.returnTo);
  }
  const note =
    parsed.data.note ??
    tx(guardResult.locale, "목록에서 진행 상태를 갱신했습니다.", "Progress was updated from the list.");
  try {
    await getPrisma().$transaction([
      getPrisma().application.update({
        where: { id },
        data: { stage: parsed.data.stage, status: parsed.data.status },
      }),
      getPrisma().progressEvent.create({
        data: {
          applicationId: id,
          occurredAt: new Date(),
          title: note.slice(0, 200),
          body: note,
          kind: "STATUS_CHANGE",
          stage: parsed.data.stage,
          fromStage: current.stage,
          toStage: parsed.data.stage,
          fromStatus: current.status,
          toStatus: parsed.data.status,
          isCustomerVisible: true,
          createdByAdminId: guardResult.session.adminUserId,
        },
      }),
    ]);
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "APPLICATION_STATUS_QUICK",
      entityType: "Application",
      entityId: id,
      ipAddress: guardResult.ip,
      metadata: {
        fromStage: current.stage,
        toStage: parsed.data.stage,
        fromStatus: current.status,
        toStatus: parsed.data.status,
      },
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "진행 상태를 변경하지 못했습니다.", "The status could not be changed.") };
  }
  refresh(id);
  redirect(`${parsed.data.returnTo}${parsed.data.returnTo.includes("?") ? "&" : "?"}notice=saved`);
}

export async function addProgressEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "applicationId");
  const stageValue = field(formData, "stage");
  const parsed = progressEventSchema.safeParse({
    occurredAt: field(formData, "occurredAt"),
    title: field(formData, "title"),
    body: field(formData, "body"),
    stage: stageValue || undefined,
    isCustomerVisible: checked(formData, "isCustomerVisible"),
  });
  if (!parsed.success || !id) return { error: invalid(guardResult.locale) };
  let occurredAt: Date;
  try {
    occurredAt = kolkataLocalToUtc(parsed.data.occurredAt);
  } catch {
    return { error: invalid(guardResult.locale) };
  }
  const versionIds = formData.getAll("documentVersionId").filter((value): value is string => typeof value === "string");
  try {
    const versions = versionIds.length
      ? await getPrisma().documentVersion.findMany({
          where: { id: { in: versionIds }, document: { applicationId: id } },
          select: { id: true },
        })
      : [];
    await getPrisma().progressEvent.create({
      data: {
        applicationId: id,
        occurredAt,
        title: parsed.data.title,
        body: parsed.data.body,
        kind: "UPDATE",
        stage: (parsed.data.stage as ProgressStage | undefined) ?? null,
        isCustomerVisible: parsed.data.isCustomerVisible,
        createdByAdminId: guardResult.session.adminUserId,
        attachments: { create: versions.map((version) => ({ documentVersionId: version.id })) },
      },
    });
    await getPrisma().application.update({ where: { id }, data: { updatedAt: new Date() } });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "PROGRESS_EVENT",
      entityType: "Application",
      entityId: id,
      ipAddress: guardResult.ip,
      metadata: { customerVisible: parsed.data.isCustomerVisible },
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "진행 이력을 저장하지 못했습니다.", "The progress update could not be saved.") };
  }
  refresh(id);
  redirect(`/admin/applications/${id}?notice=saved`);
}

export async function addInternalNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const id = field(formData, "applicationId");
  const parsed = internalNoteSchema.safeParse({ body: field(formData, "body") });
  if (!parsed.success || !id) return { error: invalid(guardResult.locale) };
  try {
    await getPrisma().internalNote.create({
      data: { applicationId: id, body: parsed.data.body, createdByAdminId: guardResult.session.adminUserId },
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "INTERNAL_NOTE",
      entityType: "Application",
      entityId: id,
      ipAddress: guardResult.ip,
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: tx(guardResult.locale, "내부 메모를 저장하지 못했습니다.", "The internal note could not be saved.") };
  }
  refresh(id);
  redirect(`/admin/applications/${id}?notice=saved`);
}

export async function uploadDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const applicationId = field(formData, "applicationId");
  const documentId = field(formData, "documentId");
  const file = formData.get("file");
  const parsed = documentMetaSchema.safeParse({
    title: field(formData, "title").trim() || (file instanceof File ? file.name.slice(0, 200) : ""),
    category: field(formData, "category"),
    description: field(formData, "description"),
    submittedOn: field(formData, "submittedOn"),
    isCustomerVisible: checked(formData, "isCustomerVisible"),
  });
  if (!parsed.success || !applicationId || !(file instanceof File)) return { error: invalid(guardResult.locale) };
  const application = await getPrisma().application.findUnique({ where: { id: applicationId }, select: { id: true, companyId: true } });
  if (!application) return { error: invalid(guardResult.locale) };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectUpload({ fileName: file.name, bytes, maxBytes: maxUploadBytes() });
  if (!inspected.ok) {
    const reason = inspected.reason;
    return {
      error: tx(
        guardResult.locale,
        reason === "size" ? "파일 크기가 제한을 초과했습니다." : "지원하지 않는 파일이거나 내용이 형식과 일치하지 않습니다.",
        reason === "size" ? "The file is larger than the upload limit." : "The file type is not supported or does not match its contents.",
      ),
    };
  }
  const existing = documentId
    ? await getPrisma().document.findFirst({
        where: { id: documentId, applicationId },
        include: { versions: { select: { versionNumber: true }, orderBy: { versionNumber: "desc" }, take: 1 } },
      })
    : null;
  if (documentId && !existing) return { error: invalid(guardResult.locale) };
  const versionNumber = (existing?.versions[0]?.versionNumber ?? 0) + 1;
  const storageKey = `companies/${application.companyId}/applications/${application.id}/documents/${existing?.id ?? "new"}/v${versionNumber}/${randomToken(8)}-${safeStorageName(file.name)}`;
  try {
    await putPrivateObject({ key: storageKey, body: bytes, contentType: inspected.mimeType });
    await getPrisma().$transaction(async (db) => {
      const document = existing
        ? await db.document.update({
            where: { id: existing.id },
            data: {
              title: parsed.data.title,
              category: parsed.data.category,
              description: parsed.data.description,
            },
          })
        : await db.document.create({
            data: {
              applicationId,
              title: parsed.data.title,
              category: parsed.data.category,
              description: parsed.data.description,
            },
          });
      if (existing) {
        await db.documentVersion.updateMany({ where: { documentId: document.id, isLatest: true }, data: { isLatest: false } });
      }
      const version = await db.documentVersion.create({
        data: {
          documentId: document.id,
          versionNumber,
          storageKey,
          originalFileName: file.name.slice(0, 180),
          mimeType: inspected.mimeType,
          sizeBytes: bytes.byteLength,
          isCustomerVisible: parsed.data.isCustomerVisible,
          isLatest: true,
          submittedOn: parsed.data.submittedOn ? new Date(`${parsed.data.submittedOn}T00:00:00.000Z`) : null,
          uploadedByAdminId: guardResult.session.adminUserId,
        },
      });
      if (!existing && parsed.data.category === "SUBMITTED") {
        const current = await db.application.findUniqueOrThrow({
          where: { id: applicationId },
          select: { stage: true, status: true, isArchived: true },
        });
        const requestedStage = checked(formData, "markAdditionalSubmitted");
        const nextStage = "ADDITIONAL_DOCUMENTS_SUBMITTED";
        const nextStatus = current.status === "ADDITIONAL_DOCUMENTS" ? "ON_TRACK" : current.status;
        const mayAdvance = !current.isArchived && current.status !== "REJECTED" && current.status !== "CANCELLED" &&
          (current.stage === "APPLICATION_RECEIVED" || current.stage === "FRRO_REVIEW");
        const changed = requestedStage && mayAdvance
          ? await db.application.updateMany({
              where: { id: applicationId, isArchived: false, stage: current.stage, status: current.status },
              data: { stage: nextStage, status: nextStatus },
            })
          : null;
        const advanced = changed?.count === 1;
        if (!advanced) await db.application.update({ where: { id: applicationId }, data: { updatedAt: new Date() } });
        await db.progressEvent.create({
          data: {
            applicationId,
            occurredAt: new Date(),
            title: advanced
              ? tx(guardResult.locale, "추가 서류 제출", "Additional documents submitted")
              : tx(guardResult.locale, "제출 서류 등록", "Submitted document recorded"),
            body: document.title,
            kind: advanced ? "STATUS_CHANGE" : "UPDATE",
            stage: advanced ? nextStage : null,
            fromStage: advanced ? current.stage : null,
            toStage: advanced ? nextStage : null,
            fromStatus: advanced ? current.status : null,
            toStatus: advanced ? nextStatus : null,
            isCustomerVisible: parsed.data.isCustomerVisible,
            createdByAdminId: guardResult.session.adminUserId,
            attachments: { create: [{ documentVersionId: version.id }] },
          },
        });
      }
      await writeAudit({
        adminUserId: guardResult.session.adminUserId,
        action: existing ? "DOCUMENT_REPLACE" : "DOCUMENT_UPLOAD",
        entityType: "Application",
        entityId: applicationId,
        ipAddress: guardResult.ip,
        metadata: { mimeType: inspected.mimeType, sizeBytes: bytes.byteLength, versionNumber, visible: parsed.data.isCustomerVisible },
      }, db);
    });
  } catch (error) {
    await deletePrivateObject(storageKey).catch(() => undefined);
    unstable_rethrow(error);
    if (error instanceof StorageNotConfiguredError) {
      return {
        error: tx(
          guardResult.locale,
          "파일 저장소가 설정되지 않았습니다. 개발 환경에서는 로컬 저장을, 운영 환경에서는 S3 설정을 사용해 주세요.",
          "File storage is not configured. Use local storage in development or set the S3 variables in production.",
        ),
      };
    }
    return { error: tx(guardResult.locale, "서류를 업로드하지 못했습니다.", "The document could not be uploaded.") };
  }
  refresh(applicationId);
  const returnTo = field(formData, "returnTo");
  if (returnTo.startsWith("/admin")) {
    redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}notice=saved`);
  }
  redirect(`/admin/applications/${applicationId}?notice=saved`);
}

export async function uploadAdditionalDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const guardResult = await guard(formData);
  if (!guardResult.session) return { error: guardResult.error };
  const applicationId = field(formData, "applicationId");
  const parsed = additionalDocumentSchema.safeParse({
    title: field(formData, "title"),
    category: field(formData, "category") || "PREPARATION",
    description: field(formData, "description"),
    returnTo: field(formData, "returnTo"),
  });
  const file = formData.get("file");
  if (!parsed.success || !applicationId || !(file instanceof File) || file.size < 1) {
    return { error: invalid(guardResult.locale) };
  }
  const application = await getPrisma().application.findUnique({
    where: { id: applicationId },
    select: { id: true, companyId: true, isArchived: true },
  });
  if (!application || application.isArchived) return { error: invalid(guardResult.locale) };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectUpload({ fileName: file.name, bytes, maxBytes: maxUploadBytes() });
  if (!inspected.ok) {
    const reason = inspected.reason;
    return {
      error: tx(
        guardResult.locale,
        reason === "size" ? "파일 크기가 제한을 초과했습니다." : "지원하지 않는 파일이거나 내용이 형식과 일치하지 않습니다.",
        reason === "size" ? "The file is larger than the upload limit." : "The file type is not supported or does not match its contents.",
      ),
    };
  }
  const fallbackTitle = tx(guardResult.locale, "추가 서류", "Additional document");
  const derivedTitle = file.name.replace(/\.[^.]+$/, "").slice(0, 200);
  const title = parsed.data.title ?? (derivedTitle || fallbackTitle);
  const versionNumber = 1;
  const storageKey = `companies/${application.companyId}/applications/${application.id}/documents/new/v${versionNumber}/${randomToken(8)}-${safeStorageName(file.name)}`;
  try {
    await putPrivateObject({ key: storageKey, body: bytes, contentType: inspected.mimeType });
    await getPrisma().$transaction(async (db) => {
      const document = await db.document.create({
        data: {
          applicationId,
          title,
          category: parsed.data.category,
          description: parsed.data.description,
        },
      });
      const version = await db.documentVersion.create({
        data: {
          documentId: document.id,
          versionNumber,
          storageKey,
          originalFileName: file.name.slice(0, 180),
          mimeType: inspected.mimeType,
          sizeBytes: bytes.byteLength,
          isCustomerVisible: true,
          isLatest: true,
          uploadedByAdminId: guardResult.session.adminUserId,
        },
      });
      const note =
        parsed.data.description ??
        tx(guardResult.locale, "추가 서류를 등록했습니다. 고객 화면에서 확인할 수 있습니다.", "An additional document was uploaded and is visible to the customer.");
      await db.progressEvent.create({
        data: {
          applicationId,
          occurredAt: new Date(),
          title: tx(guardResult.locale, "추가 서류 제출", "Additional document submitted"),
          body: note,
          kind: "UPDATE",
          stage: "DOCUMENTS_PREPARING",
          isCustomerVisible: true,
          createdByAdminId: guardResult.session.adminUserId,
          attachments: { create: [{ documentVersionId: version.id }] },
        },
      });
      await db.application.update({ where: { id: applicationId }, data: { updatedAt: new Date() } });
    });
    await writeAudit({
      adminUserId: guardResult.session.adminUserId,
      action: "DOCUMENT_UPLOAD_CUSTOMER",
      entityType: "Application",
      entityId: applicationId,
      ipAddress: guardResult.ip,
      metadata: { mimeType: inspected.mimeType, sizeBytes: bytes.byteLength, visible: true },
    });
  } catch (error) {
    await deletePrivateObject(storageKey).catch(() => undefined);
    unstable_rethrow(error);
    if (error instanceof StorageNotConfiguredError) {
      return {
        error: tx(
          guardResult.locale,
          "파일 저장소가 설정되지 않았습니다. 개발 환경에서는 로컬 저장을, 운영 환경에서는 S3 설정을 사용해 주세요.",
          "File storage is not configured. Use local storage in development or set the S3 variables in production.",
        ),
      };
    }
    return { error: tx(guardResult.locale, "서류를 업로드하지 못했습니다.", "The document could not be uploaded.") };
  }
  refresh(applicationId);
  redirect(`${parsed.data.returnTo}${parsed.data.returnTo.includes("?") ? "&" : "?"}notice=saved`);
}

export async function setDocumentVisibility(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/applications");
  const versionId = field(formData, "versionId");
  const version = await getPrisma().documentVersion.findUnique({
    where: { id: versionId },
    include: { document: { select: { applicationId: true } } },
  });
  if (!version) redirect("/admin/applications");
  const visible = checked(formData, "isCustomerVisible");
  await getPrisma().documentVersion.update({ where: { id: version.id }, data: { isCustomerVisible: visible } });
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: "DOCUMENT_VISIBILITY",
    entityType: "DocumentVersion",
    entityId: version.id,
    ipAddress: guardResult.ip,
    metadata: { visible },
  });
  refresh(version.document.applicationId);
  redirect(`/admin/applications/${version.document.applicationId}?notice=saved`);
}

export async function archiveApplication(formData: FormData): Promise<void> {
  const guardResult = await guard(formData);
  if (!guardResult.session) redirect("/admin/applications");
  const id = field(formData, "applicationId");
  const archived = checked(formData, "isArchived");
  await getPrisma().application.update({ where: { id }, data: { isArchived: archived } });
  await writeAudit({
    adminUserId: guardResult.session.adminUserId,
    action: archived ? "APPLICATION_ARCHIVE" : "APPLICATION_RESTORE",
    entityType: "Application",
    entityId: id,
    ipAddress: guardResult.ip,
  });
  refresh(id);
  redirect(`/admin/applications/${id}?notice=saved`);
}
