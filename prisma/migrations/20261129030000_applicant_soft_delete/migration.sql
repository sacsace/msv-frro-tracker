ALTER TABLE "Applicant" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "Applicant_companyId_deletedAt_idx" ON "Applicant"("companyId", "deletedAt");
DROP INDEX "Applicant_companyId_idx";
