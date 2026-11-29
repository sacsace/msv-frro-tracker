CREATE TABLE "MailSettings" (
    "id" TEXT NOT NULL,
    "live" BOOLEAN NOT NULL DEFAULT false,
    "from" TEXT NOT NULL,
    "replyTo" TEXT,
    "encryptedApiKey" TEXT,
    CONSTRAINT "MailSettings_pkey" PRIMARY KEY ("id")
);
