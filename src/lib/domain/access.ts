import type { DocumentCategory, ProgressStage, ServiceType } from "@/lib/domain/cases";

export type CustomerEventInput = {
  id: string;
  occurredAt: string;
  title: string;
  body: string;
  stage: ProgressStage | null;
  isCustomerVisible: boolean;
};

export type CustomerVersionInput = {
  id: string;
  versionNumber: number;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
  submittedOn: string | null;
  isCustomerVisible: boolean;
  canPreview: boolean;
};

export type CustomerDocumentInput = {
  id: string;
  title: string;
  category: DocumentCategory;
  description: string | null;
  versions: CustomerVersionInput[];
};

export type CustomerApplicationInput = {
  id: string;
  companyId: string;
  companyName: string;
  applicantName: string;
  nationality: string;
  serviceType: ServiceType;
  frroOffice: string | null;
  applicationNumber: string | null;
  receivedOn: string | null;
  visaType: string | null;
  visaExpiresOn: string | null;
  msvOwnerName: string | null;
  stage: ProgressStage;
  status: import("@/lib/domain/cases").CaseStatus;
  nextAction: string | null;
  nextActionParty: import("@/lib/domain/cases").ActionParty | null;
  nextActionDueOn: string | null;
  expectedCompletionOn: string | null;
  updatedAt: string;
  isVisibleToCustomer: boolean;
  isArchived: boolean;
  events: CustomerEventInput[];
  documents: CustomerDocumentInput[];
  internalNotes?: { id: string; body: string }[];
};

export type CustomerDocumentView = {
  id: string;
  versionId: string;
  title: string;
  category: DocumentCategory;
  description: string | null;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
  submittedOn: string | null;
  versionNumber: number;
  canPreview: boolean;
  isLatestVisible: boolean;
};

export type CustomerApplicationView = Omit<
  CustomerApplicationInput,
  "events" | "documents" | "internalNotes" | "isVisibleToCustomer" | "isArchived" | "companyId"
> & {
  events: Omit<CustomerEventInput, "isCustomerVisible">[];
  documents: CustomerDocumentView[];
};

export function toCustomerApplication(
  application: CustomerApplicationInput,
  viewerCompanyId: string,
): CustomerApplicationView | null {
  if (application.companyId !== viewerCompanyId) return null;
  if (!application.isVisibleToCustomer || application.isArchived) return null;

  const documents = application.documents.flatMap((document) => {
    const visible = document.versions
      .filter((version) => version.isCustomerVisible)
      .sort((left, right) => right.versionNumber - left.versionNumber);
    const latest = visible[0]?.versionNumber;
    return visible.map((version) => ({
      id: document.id,
      versionId: version.id,
      title: document.title,
      category: document.category,
      description: document.description,
      fileName: version.fileName,
      mimeType: version.mimeType,
      uploadedAt: version.uploadedAt,
      submittedOn: version.submittedOn,
      versionNumber: version.versionNumber,
      canPreview: version.canPreview,
      isLatestVisible: version.versionNumber === latest,
    }));
  });

  return {
    id: application.id,
    companyName: application.companyName,
    applicantName: application.applicantName,
    nationality: application.nationality,
    serviceType: application.serviceType,
    frroOffice: application.frroOffice,
    applicationNumber: application.applicationNumber,
    receivedOn: application.receivedOn,
    visaType: application.visaType,
    visaExpiresOn: application.visaExpiresOn,
    msvOwnerName: application.msvOwnerName,
    stage: application.stage,
    status: application.status,
    nextAction: application.nextAction,
    nextActionParty: application.nextActionParty,
    nextActionDueOn: application.nextActionDueOn,
    expectedCompletionOn: application.expectedCompletionOn,
    updatedAt: application.updatedAt,
    events: application.events
      .filter((event) => event.isCustomerVisible)
      .map((event) => ({
        id: event.id,
        occurredAt: event.occurredAt,
        title: event.title,
        body: event.body,
        stage: event.stage,
      })),
    documents,
  };
}

export function canCustomerReadVersion(input: {
  sessionCompanyId: string;
  companyId: string;
  applicationVisible: boolean;
  applicationArchived: boolean;
  versionVisible: boolean;
}): boolean {
  return (
    input.sessionCompanyId === input.companyId &&
    input.applicationVisible &&
    !input.applicationArchived &&
    input.versionVisible
  );
}

export function companyAccessChangePlan(input: {
  nextActive: boolean;
  passwordUpdated: boolean;
}): { revokeCustomerSessions: boolean } {
  return { revokeCustomerSessions: !input.nextActive || input.passwordUpdated };
}
