-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('ROOT', 'ADMIN');

-- AlterTable
ALTER TABLE "AdminUser" ADD COLUMN "loginId" TEXT,
ADD COLUMN "role" "AdminRole" NOT NULL DEFAULT 'ADMIN';

-- Backfill loginId from email local-part for existing admins
UPDATE "AdminUser"
SET "loginId" = lower(split_part("email", '@', 1))
WHERE "loginId" IS NULL AND "email" IS NOT NULL;

UPDATE "AdminUser"
SET "loginId" = lower("id")
WHERE "loginId" IS NULL OR "loginId" = '';

-- AlterTable
ALTER TABLE "AdminUser" ALTER COLUMN "loginId" SET NOT NULL;
ALTER TABLE "AdminUser" ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_loginId_key" ON "AdminUser"("loginId");
