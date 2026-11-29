BEGIN;

ALTER TABLE "Applicant" ADD COLUMN "passportNumber" TEXT;
ALTER TABLE "VisaRecord" ADD COLUMN "startsOn" DATE;

CREATE UNIQUE INDEX "VisaRecord_one_current_per_applicant"
  ON "VisaRecord" ("applicantId") WHERE "isCurrent" = true;

COMMIT;
