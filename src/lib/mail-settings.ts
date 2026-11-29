import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { emailRuntime, sessionSecret } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";

export const MAIL_SETTINGS_ID = "default";

function encryptionKey(legacy: boolean) {
  const secret = legacy ? sessionSecret() : process.env.MAIL_SETTINGS_ENCRYPTION_KEY?.trim();
  if (!secret || secret.length < 32) throw new Error("MAIL_SETTINGS_ENCRYPTION_KEY must be at least 32 characters");
  return scryptSync(secret, legacy ? "msv-frro-mail-settings-v1" : "msv-frro-mail-settings-v2", 32);
}

export function encryptMailKey(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(false), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return "v2:" + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function decryptMailKey(value: string) {
  const legacy = !value.startsWith("v2:");
  const data = Buffer.from(legacy ? value : value.slice(3), "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(legacy), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
}

export function readMailSettings() {
  return getPrisma().mailSettings.findUnique({ where: { id: MAIL_SETTINGS_ID } });
}

export async function configuredEmailRuntime() {
  const fallback = emailRuntime();
  const settings = await readMailSettings();
  if (!settings) return fallback;

  return {
    ...fallback,
    mode: settings.live ? "live" as const : "preview" as const,
    from: fallback.gmail ? fallback.from : settings.from,
    replyTo: settings.replyTo,
    apiKey: settings.live && !fallback.gmail && settings.encryptedApiKey ? decryptMailKey(settings.encryptedApiKey) : fallback.apiKey,
  };
}
