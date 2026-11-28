-- AlterTable
ALTER TABLE "Applicant" ADD COLUMN "listNo" TEXT,
ADD COLUMN "englishName" TEXT,
ADD COLUMN "rosterNote" TEXT;

-- AlterTable
ALTER TABLE "VisaRecord" ADD COLUMN "frroValidFrom" DATE,
ADD COLUMN "frroValidTo" DATE;

-- CreateIndex
CREATE INDEX "Applicant_englishName_idx" ON "Applicant"("englishName");

-- CreateIndex
CREATE INDEX "Applicant_listNo_idx" ON "Applicant"("listNo");
