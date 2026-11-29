import type { ActionParty, CaseStatus, DocumentCategory, ProgressStage, ServiceType } from "@/lib/domain/cases";

export type Locale = "ko" | "en";

export function tx(locale: Locale, korean: string, english: string): string {
  return locale === "ko" ? korean : english;
}

export function visaTypeLabel(locale: Locale, value: string | null | undefined): string {
  const normalized = value?.trim().toUpperCase();
  const dependentCode = normalized?.match(/^(?:.*\()?((?:E-?[12]|B-?1)X)\)?$/)?.[1].replace("-", "");
  switch (dependentCode) {
    case "E2X":
      return tx(locale, "주재원 비자 동반 비자 (E-2X)", "Expatriate Dependent Visa (E-2X)");
    case "E1X":
      return tx(locale, "취업 비자 동반 비자 (E-1X)", "Employment Dependent Visa (E-1X)");
    case "B1X":
      return tx(locale, "사업주 비자 동반 비자 (B-1X)", "Business Owner Dependent Visa (B-1X)");
  }
  if (normalized === "E1" || normalized === "E-1" || normalized === "EMPLOYMENT VISA (E1)") {
    return tx(locale, "취업 비자 (E1)", "Employment Visa (E1)");
  }
  if (normalized === "E2" || normalized === "E-2" || normalized === "EMPLOYMENT VISA (E2)") {
    return tx(locale, "주재원 비자 (E2)", "Expatriate Visa (E2)");
  }
  if (normalized === "F" || normalized === "FOREIGN STUDENT VISA (F)" || normalized === "STUDENT VISA (F)") {
    return tx(locale, "학생 비자 (F)", "Foreign Student Visa (F)");
  }
  const businessCode = normalized?.match(/^(?:B-?([1-4])|BUSINESS VISA \(B-?([1-4])\))$/);
  switch (businessCode?.[1] ?? businessCode?.[2]) {
    case "1":
      return tx(locale, "사업주 비자 (B-1)", "Business Owner Visa (B-1)");
    case "2":
      return tx(locale, "비즈니스 비자 (B-2)", "Business Visa (B-2)");
    case "3":
      return tx(locale, "문화·공연 비자 (B-3, 기존 코드)", "Cultural Activities Visa (B-3, legacy)");
    case "4":
      return tx(locale, "생산투자 비자 (B-4, 기존 코드)", "Production Investment Visa (B-4, legacy)");
  }
  return value ?? "";
}

const serviceLabels: Record<ServiceType, Record<Locale, string>> = {
  FRRO_REGISTRATION: { ko: "체류허가", en: "Residence permit" },
  VISA_EXTENSION: { ko: "비자 연장", en: "Visa extension" },
  VISA_CONVERSION: { ko: "비자 전환", en: "Visa conversion" },
  EXIT_PERMIT: { ko: "출국 허가", en: "Exit permit" },
  ADDRESS_CHANGE: { ko: "주소 변경", en: "Address change" },
  OTHER: { ko: "기타", en: "Other" },
};

const stageLabels: Record<ProgressStage, Record<Locale, string>> = {
  DOCUMENTS_PREPARING: { ko: "서류 준비 중", en: "Preparing documents" },
  DOCUMENTS_UNDER_REVIEW: { ko: "서류 검토 중", en: "Reviewing documents" },
  APPLICATION_RECEIVED: { ko: "신청 접수 완료", en: "Application received" },
  FRRO_REVIEW: { ko: "FRRO 심사 중", en: "FRRO review" },
  ADDITIONAL_DOCUMENTS_SUBMITTED: { ko: "추가 서류 제출", en: "Additional documents submitted" },
  APPROVED: { ko: "승인 완료", en: "Approved" },
  COMPLETED: { ko: "업무 완료", en: "Completed" },
};

const statusLabels: Record<CaseStatus, Record<Locale, string>> = {
  ON_TRACK: { ko: "정상 진행", en: "On track" },
  CUSTOMER_ACTION_REQUIRED: { ko: "고객 조치 필요", en: "Customer action needed" },
  ADDITIONAL_DOCUMENTS: { ko: "추가 서류 요청", en: "Additional documents" },
  VISIT_REQUIRED: { ko: "방문 필요", en: "Visit required" },
  ON_HOLD: { ko: "보류", en: "On hold" },
  REJECTED: { ko: "반려", en: "Rejected" },
  CANCELLED: { ko: "취소", en: "Cancelled" },
};

const partyLabels: Record<ActionParty, Record<Locale, string>> = {
  MSV: { ko: "MSV", en: "MSV" },
  CUSTOMER: { ko: "고객", en: "Customer" },
  FRRO: { ko: "FRRO", en: "FRRO" },
};

const categoryLabels: Record<DocumentCategory, Record<Locale, string>> = {
  PREPARATION: { ko: "신청 준비 서류", en: "Preparation documents" },
  SUBMITTED: { ko: "제출 완료 서류", en: "Submitted documents" },
  FRRO_REQUEST: { ko: "FRRO 요청 및 통지", en: "FRRO requests and notices" },
  APPROVAL: { ko: "승인서 및 최종 발급 서류", en: "Approvals and issued documents" },
  OTHER: { ko: "기타", en: "Other" },
};

export function serviceLabel(locale: Locale, value: ServiceType): string {
  return serviceLabels[value][locale];
}
export function stageLabel(locale: Locale, value: ProgressStage): string {
  return stageLabels[value][locale];
}
export function statusLabel(locale: Locale, value: CaseStatus): string {
  return statusLabels[value][locale];
}
export function partyLabel(locale: Locale, value: ActionParty): string {
  return partyLabels[value][locale];
}
export function categoryLabel(locale: Locale, value: DocumentCategory): string {
  return categoryLabels[value][locale];
}

export function deliveryStateLabel(locale: Locale, value: string): string {
  const labels: Record<string, Record<Locale, string>> = {
    PENDING: { ko: "대기", en: "Pending" },
    SENDING: { ko: "발송 중", en: "Sending" },
    ACCEPTED: { ko: "제공자 접수", en: "Accepted by provider" },
    FAILED: { ko: "실패", en: "Failed" },
    UNCERTAIN: { ko: "결과 확인 필요", en: "Needs confirmation" },
    PREVIEWED: { ko: "미리보기만 저장", en: "Preview only" },
    CANCELLED: { ko: "취소", en: "Cancelled" },
  };
  return labels[value]?.[locale] ?? value;
}

export function kindLabel(locale: Locale, value: string): string {
  const labels: Record<string, Record<Locale, string>> = {
    SCHEDULED: { ko: "정기", en: "Scheduled" },
    CATCHUP: { ko: "보완", en: "Catch-up" },
    TEST: { ko: "테스트", en: "Test" },
    MANUAL: { ko: "수동", en: "Manual" },
  };
  return labels[value]?.[locale] ?? value;
}
