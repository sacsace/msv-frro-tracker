import { z } from "zod";
import {
  ACTION_PARTIES,
  CASE_STATUSES,
  DOCUMENT_CATEGORIES,
  PROGRESS_STAGES,
  SERVICE_TYPES,
} from "@/lib/domain/cases";
import { isIsoDate } from "@/lib/domain/dates";
import { isEmailAddress } from "@/lib/domain/recipients";

export const localeSchema = z.enum(["ko", "en"]);

const optionalDate = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .refine((value) => value === null || isIsoDate(value), "Invalid date");

export const companyCreateSchema = z.object({
  publicName: z.string().trim().min(1).max(160),
  password: z.string().min(8).max(200),
  isActive: z.boolean(),
  notificationLocale: localeSchema,
  notificationsEnabled: z.boolean(),
});

export const companyUpdateSchema = companyCreateSchema.extend({
  password: z.string().max(200).refine((value) => value.length === 0 || value.length >= 8),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().max(320).refine(isEmailAddress, "Invalid email"),
  isNotificationRecipient: z.boolean(),
});

export const applicantSchema = z.object({
  companyId: z.string().trim().min(1),
  fullName: z.string().trim().min(1).max(160),
  englishName: z.string().trim().max(160).transform((value) => (value === "" ? null : value)),
  passportNumber: z.string().trim().max(40).transform((value) => value || null),
  nationality: z.string().trim().min(1).max(120),
  rosterNote: z.string().trim().max(2000).transform((value) => (value === "" ? null : value)),
  msvOwnerId: z.string().trim().transform((value) => (value === "" ? null : value)),
  overrideNotificationEmails: z.array(z.string().trim().max(320)).max(20),
});

const visaNumberSchema = z.string().trim().max(120).transform((value) => value || null).optional();

export const visaSchema = z.object({
  visaNumber: visaNumberSchema,
  visaType: z.string().trim().max(120).transform((value) => (value === "" ? null : value)),
  startsOn: optionalDate,
  expiresOn: optionalDate,
  frroValidFrom: optionalDate,
  frroValidTo: optionalDate,
  isCurrent: z.boolean(),
  notificationsEnabled: z.boolean(),
}).refine(({ startsOn, expiresOn }) => !startsOn || !expiresOn || startsOn <= expiresOn);

export const initialVisaSchema = z.object({
  visaNumber: visaNumberSchema,
  visaType: z.string().trim().min(1).max(120),
  startsOn: z.string().trim().refine(isIsoDate),
  expiresOn: z.string().trim().refine(isIsoDate),
}).refine(({ startsOn, expiresOn }) => startsOn <= expiresOn);

export const applicationSchema = z.object({
  companyId: z.string().trim().min(1),
  applicantId: z.string().trim().min(1),
  visaRecordId: z.string().trim().transform((value) => (value === "" ? null : value)),
  serviceType: z.enum(SERVICE_TYPES),
  frroOffice: z.string().trim().max(160).transform((value) => (value === "" ? null : value)),
  applicationNumber: z.string().trim().max(120).transform((value) => (value === "" ? null : value)),
  receivedOn: optionalDate,
  msvOwnerId: z.string().trim().transform((value) => (value === "" ? null : value)),
  nextAction: z.string().trim().max(500).transform((value) => (value === "" ? null : value)),
  nextActionParty: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || ACTION_PARTIES.includes(value as (typeof ACTION_PARTIES)[number])),
  nextActionDueOn: optionalDate,
  expectedCompletionOn: optionalDate,
  isVisibleToCustomer: z.boolean(),
});

export const statusChangeSchema = z.object({
  stage: z.enum(PROGRESS_STAGES),
  status: z.enum(CASE_STATUSES),
  nextAction: z.string().trim().max(500).transform((value) => (value === "" ? null : value)),
  nextActionParty: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || ACTION_PARTIES.includes(value as (typeof ACTION_PARTIES)[number])),
  nextActionDueOn: optionalDate,
  expectedCompletionOn: optionalDate,
  note: z.string().trim().max(4000),
  isCustomerVisible: z.boolean(),
});

export const quickStatusSchema = z.object({
  stage: z.enum(PROGRESS_STAGES),
  status: z.enum(CASE_STATUSES),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value === "" ? null : value)),
  returnTo: z
    .string()
    .trim()
    .max(300)
    .transform((value) => (value.startsWith("/admin") ? value : "/admin/applications")),
});

export const progressEventSchema = z.object({
  occurredAt: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(8000),
  stage: z.enum(PROGRESS_STAGES).optional(),
  isCustomerVisible: z.boolean(),
});

export const internalNoteSchema = z.object({
  body: z.string().trim().min(1).max(8000),
});

export const documentMetaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.enum(DOCUMENT_CATEGORIES),
  description: z.string().trim().max(2000).transform((value) => (value === "" ? null : value)),
  submittedOn: optionalDate,
  isCustomerVisible: z.boolean(),
});

export const additionalDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .max(200)
    .transform((value) => (value === "" ? null : value)),
  category: z.enum(DOCUMENT_CATEGORIES),
  description: z.string().trim().max(2000).transform((value) => (value === "" ? null : value)),
  returnTo: z
    .string()
    .trim()
    .max(300)
    .transform((value) => (value.startsWith("/admin") ? value : "/admin/applicants")),
});

export function checked(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}

export function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
