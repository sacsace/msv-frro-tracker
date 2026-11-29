export const SERVICE_TYPES = [
  "FRRO_REGISTRATION",
  "VISA_EXTENSION",
  "EXIT_PERMIT",
  "VISA_CONVERSION",
  "ADDRESS_CHANGE",
  "OTHER",
] as const;

export const REGISTRATION_SERVICE_TYPES = SERVICE_TYPES.filter((type) => type !== "OTHER");

export const PROGRESS_STAGES = [
  "DOCUMENTS_PREPARING",
  "DOCUMENTS_UNDER_REVIEW",
  "APPLICATION_RECEIVED",
  "FRRO_REVIEW",
  "ADDITIONAL_DOCUMENTS_SUBMITTED",
  "APPROVED",
  "COMPLETED",
] as const;

export const CASE_STATUSES = [
  "ON_TRACK",
  "CUSTOMER_ACTION_REQUIRED",
  "ADDITIONAL_DOCUMENTS",
  "VISIT_REQUIRED",
  "ON_HOLD",
  "REJECTED",
  "CANCELLED",
] as const;

export const ACTION_PARTIES = ["MSV", "CUSTOMER", "FRRO"] as const;

export const DOCUMENT_CATEGORIES = [
  "PREPARATION",
  "SUBMITTED",
  "FRRO_REQUEST",
  "APPROVAL",
  "OTHER",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];
export type ProgressStage = (typeof PROGRESS_STAGES)[number];
export type CaseStatus = (typeof CASE_STATUSES)[number];
export type ActionParty = (typeof ACTION_PARTIES)[number];
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

const CLOSED_STATUSES = new Set<CaseStatus>(["REJECTED", "CANCELLED"]);
const CUSTOMER_ACTION_STATUSES = new Set<CaseStatus>([
  "CUSTOMER_ACTION_REQUIRED",
  "ADDITIONAL_DOCUMENTS",
  "VISIT_REQUIRED",
]);

export type CaseCounterInput = {
  stage: ProgressStage;
  status: CaseStatus;
};

export type CaseSummary = {
  total: number;
  inProgress: number;
  customerAction: number;
  completed: number;
};

export function isClosedStatus(status: CaseStatus): boolean {
  return CLOSED_STATUSES.has(status);
}

export function isCustomerAction(status: CaseStatus): boolean {
  return CUSTOMER_ACTION_STATUSES.has(status);
}

/** Completed work is stage COMPLETED. Rejected and cancelled cases are never completed. */
export function isCompletedCase(item: CaseCounterInput): boolean {
  return item.stage === "COMPLETED" && !isClosedStatus(item.status);
}

export function summarizeCases(items: CaseCounterInput[]): CaseSummary {
  return items.reduce<CaseSummary>(
    (summary, item) => {
      summary.total += 1;
      if (isCompletedCase(item)) summary.completed += 1;
      else if (!isClosedStatus(item.status)) summary.inProgress += 1;
      if (isCustomerAction(item.status) && !isClosedStatus(item.status)) {
        summary.customerAction += 1;
      }
      return summary;
    },
    { total: 0, inProgress: 0, customerAction: 0, completed: 0 },
  );
}

export type VisaReminderSource = {
  isCurrent: boolean;
  notificationsEnabled: boolean;
  companyActive: boolean;
  expiresOn: string | null;
};

/**
 * Visa expiry reminders follow the visa record only.
 * A completed FRRO application does not turn the reminder off.
 */
export function isVisaReminderEnabled(visa: VisaReminderSource): boolean {
  return visa.companyActive && visa.isCurrent && visa.notificationsEnabled && Boolean(visa.expiresOn);
}
