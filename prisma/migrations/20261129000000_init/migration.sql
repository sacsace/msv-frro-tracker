-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('ko', 'en');

-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('FRRO_REGISTRATION', 'VISA_EXTENSION', 'VISA_CONVERSION', 'EXIT_PERMIT', 'OTHER');

-- CreateEnum
CREATE TYPE "ProgressStage" AS ENUM ('DOCUMENTS_PREPARING', 'DOCUMENTS_UNDER_REVIEW', 'APPLICATION_RECEIVED', 'FRRO_REVIEW', 'APPROVED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('ON_TRACK', 'CUSTOMER_ACTION_REQUIRED', 'ADDITIONAL_DOCUMENTS', 'VISIT_REQUIRED', 'ON_HOLD', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ActionParty" AS ENUM ('MSV', 'CUSTOMER', 'FRRO');

-- CreateEnum
CREATE TYPE "ProgressEventKind" AS ENUM ('UPDATE', 'STATUS_CHANGE');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('PREPARATION', 'SUBMITTED', 'FRRO_REQUEST', 'APPROVAL', 'OTHER');

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('SCHEDULED', 'CATCHUP', 'TEST', 'MANUAL');

-- CreateEnum
CREATE TYPE "DeliveryState" AS ENUM ('PENDING', 'SENDING', 'ACCEPTED', 'FAILED', 'UNCERTAIN', 'PREVIEWED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RecipientRole" AS ENUM ('CUSTOMER', 'MSV');

-- CreateEnum
CREATE TYPE "JobState" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'NEEDS_REVIEW');

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "publicName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notificationLocale" "Locale" NOT NULL DEFAULT 'ko',
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "passwordChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyContact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "isNotificationRecipient" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Applicant" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "nationality" TEXT NOT NULL,
    "msvOwnerId" TEXT,
    "overrideNotificationEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Applicant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VisaRecord" (
    "id" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "visaType" TEXT,
    "expiresOn" DATE,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisaRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "visaRecordId" TEXT,
    "serviceType" "ServiceType" NOT NULL,
    "frroOffice" TEXT,
    "applicationNumber" TEXT,
    "receivedOn" DATE,
    "msvOwnerId" TEXT,
    "stage" "ProgressStage" NOT NULL DEFAULT 'DOCUMENTS_PREPARING',
    "status" "CaseStatus" NOT NULL DEFAULT 'ON_TRACK',
    "nextAction" TEXT,
    "nextActionParty" "ActionParty",
    "nextActionDueOn" DATE,
    "expectedCompletionOn" DATE,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "isVisibleToCustomer" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "kind" "ProgressEventKind" NOT NULL DEFAULT 'UPDATE',
    "stage" "ProgressStage",
    "fromStage" "ProgressStage",
    "toStage" "ProgressStage",
    "fromStatus" "CaseStatus",
    "toStatus" "CaseStatus",
    "isCustomerVisible" BOOLEAN NOT NULL DEFAULT false,
    "createdByAdminId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InternalNote" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdByAdminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InternalNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "DocumentCategory" NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "isCustomerVisible" BOOLEAN NOT NULL DEFAULT false,
    "isLatest" BOOLEAN NOT NULL DEFAULT true,
    "submittedOn" DATE,
    "uploadedByAdminId" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressEventDocument" (
    "eventId" TEXT NOT NULL,
    "documentVersionId" TEXT NOT NULL,

    CONSTRAINT "ProgressEventDocument_pkey" PRIMARY KEY ("eventId","documentVersionId")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "csrfToken" TEXT NOT NULL,
    "kind" "SessionKind" NOT NULL,
    "companyId" TEXT,
    "adminUserId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userAgent" TEXT,
    "ipAddress" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationJob" (
    "id" TEXT NOT NULL,
    "visaRecordId" TEXT NOT NULL,
    "expiresOn" DATE NOT NULL,
    "scheduledFor" DATE NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "state" "JobState" NOT NULL DEFAULT 'PENDING',
    "operationalKey" TEXT,
    "lockedAt" TIMESTAMP(3),
    "lockToken" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDelivery" (
    "id" TEXT NOT NULL,
    "jobId" TEXT,
    "visaRecordId" TEXT NOT NULL,
    "expiresOn" DATE NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientRole" "RecipientRole" NOT NULL,
    "locale" "Locale" NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "state" "DeliveryState" NOT NULL DEFAULT 'PENDING',
    "providerMessageId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "errorSummary" TEXT,
    "subjectSnapshot" TEXT,
    "contentSnapshot" JSONB,
    "triggeredByAdminId" TEXT,
    "manualReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulerLock" (
    "name" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchedulerLock_pkey" PRIMARY KEY ("name")
);

-- CreateIndex
CREATE UNIQUE INDEX "Company_publicName_key" ON "Company"("publicName");

-- CreateIndex
CREATE INDEX "Company_isActive_idx" ON "Company"("isActive");

-- CreateIndex
CREATE INDEX "CompanyContact_companyId_idx" ON "CompanyContact"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyContact_companyId_email_key" ON "CompanyContact"("companyId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- CreateIndex
CREATE INDEX "Applicant_companyId_idx" ON "Applicant"("companyId");

-- CreateIndex
CREATE INDEX "Applicant_fullName_idx" ON "Applicant"("fullName");

-- CreateIndex
CREATE INDEX "VisaRecord_applicantId_isCurrent_idx" ON "VisaRecord"("applicantId", "isCurrent");

-- CreateIndex
CREATE INDEX "VisaRecord_expiresOn_idx" ON "VisaRecord"("expiresOn");

-- CreateIndex
CREATE INDEX "Application_companyId_isVisibleToCustomer_isArchived_idx" ON "Application"("companyId", "isVisibleToCustomer", "isArchived");

-- CreateIndex
CREATE INDEX "Application_status_stage_idx" ON "Application"("status", "stage");

-- CreateIndex
CREATE INDEX "Application_msvOwnerId_idx" ON "Application"("msvOwnerId");

-- CreateIndex
CREATE INDEX "Application_nextActionDueOn_idx" ON "Application"("nextActionDueOn");

-- CreateIndex
CREATE INDEX "ProgressEvent_applicationId_occurredAt_idx" ON "ProgressEvent"("applicationId", "occurredAt");

-- CreateIndex
CREATE INDEX "ProgressEvent_applicationId_isCustomerVisible_idx" ON "ProgressEvent"("applicationId", "isCustomerVisible");

-- CreateIndex
CREATE INDEX "InternalNote_applicationId_idx" ON "InternalNote"("applicationId");

-- CreateIndex
CREATE INDEX "Document_applicationId_idx" ON "Document"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_storageKey_key" ON "DocumentVersion"("storageKey");

-- CreateIndex
CREATE INDEX "DocumentVersion_documentId_isLatest_idx" ON "DocumentVersion"("documentId", "isLatest");

-- CreateIndex
CREATE INDEX "DocumentVersion_documentId_isCustomerVisible_idx" ON "DocumentVersion"("documentId", "isCustomerVisible");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_documentId_versionNumber_key" ON "DocumentVersion"("documentId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_companyId_idx" ON "Session"("companyId");

-- CreateIndex
CREATE INDEX "Session_adminUserId_idx" ON "Session"("adminUserId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationJob_operationalKey_key" ON "NotificationJob"("operationalKey");

-- CreateIndex
CREATE INDEX "NotificationJob_state_scheduledFor_idx" ON "NotificationJob"("state", "scheduledFor");

-- CreateIndex
CREATE INDEX "NotificationJob_visaRecordId_expiresOn_idx" ON "NotificationJob"("visaRecordId", "expiresOn");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_idempotencyKey_key" ON "EmailDelivery"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailDelivery_dedupeKey_key" ON "EmailDelivery"("dedupeKey");

-- CreateIndex
CREATE INDEX "EmailDelivery_visaRecordId_expiresOn_idx" ON "EmailDelivery"("visaRecordId", "expiresOn");

-- CreateIndex
CREATE INDEX "EmailDelivery_state_nextRetryAt_idx" ON "EmailDelivery"("state", "nextRetryAt");

-- CreateIndex
CREATE INDEX "EmailDelivery_kind_state_idx" ON "EmailDelivery"("kind", "state");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_scope_subject_ipAddress_createdAt_idx" ON "LoginAttempt"("scope", "subject", "ipAddress", "createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_scope_ipAddress_createdAt_idx" ON "LoginAttempt"("scope", "ipAddress", "createdAt");

-- AddForeignKey
ALTER TABLE "CompanyContact" ADD CONSTRAINT "CompanyContact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Applicant" ADD CONSTRAINT "Applicant_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Applicant" ADD CONSTRAINT "Applicant_msvOwnerId_fkey" FOREIGN KEY ("msvOwnerId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisaRecord" ADD CONSTRAINT "VisaRecord_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "Applicant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "Applicant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_visaRecordId_fkey" FOREIGN KEY ("visaRecordId") REFERENCES "VisaRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_msvOwnerId_fkey" FOREIGN KEY ("msvOwnerId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEvent" ADD CONSTRAINT "ProgressEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEvent" ADD CONSTRAINT "ProgressEvent_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalNote" ADD CONSTRAINT "InternalNote_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalNote" ADD CONSTRAINT "InternalNote_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_uploadedByAdminId_fkey" FOREIGN KEY ("uploadedByAdminId") REFERENCES "AdminUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEventDocument" ADD CONSTRAINT "ProgressEventDocument_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ProgressEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEventDocument" ADD CONSTRAINT "ProgressEventDocument_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationJob" ADD CONSTRAINT "NotificationJob_visaRecordId_fkey" FOREIGN KEY ("visaRecordId") REFERENCES "VisaRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "NotificationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_visaRecordId_fkey" FOREIGN KEY ("visaRecordId") REFERENCES "VisaRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailDelivery" ADD CONSTRAINT "EmailDelivery_triggeredByAdminId_fkey" FOREIGN KEY ("triggeredByAdminId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
