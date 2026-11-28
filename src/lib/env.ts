export function appUrl(): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new Error("APP_URL is not set");
}

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim() ?? "";
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return secret;
}

export function cronSecret(): string {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < 16) throw new Error("CRON_SECRET is not set");
  return secret;
}

export function maxUploadBytes(): number {
  const parsed = Number(process.env.MAX_UPLOAD_MB ?? 20);
  const mb = Number.isFinite(parsed) && parsed > 0 ? parsed : 20;
  return Math.floor(mb * 1024 * 1024);
}

export function cookieSecure(): boolean {
  return process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true";
}

export type EmailRuntime = {
  mode: "preview" | "live";
  apiKey: string | null;
  apiUrl: string;
  from: string;
  replyTo: string | null;
  allowlist: string[];
};

export function emailRuntime(): EmailRuntime {
  const apiKey = process.env.EMAIL_API_KEY?.trim() || null;
  const forcedPreview = process.env.EMAIL_MODE === "preview" || !apiKey;
  const allowlist = (process.env.EMAIL_TEST_ALLOWLIST ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return {
    mode: forcedPreview ? "preview" : "live",
    apiKey,
    apiUrl: process.env.EMAIL_API_URL?.trim() || "https://api.resend.com/emails",
    from: process.env.EMAIL_FROM?.trim() || "MSV FRRO Tracker <notifications@example.com>",
    replyTo: process.env.EMAIL_REPLY_TO?.trim() || null,
    allowlist,
  };
}

export function defaultMsvEmail(): string | null {
  const value = process.env.MSV_DEFAULT_NOTIFICATION_EMAIL?.trim() || null;
  return value;
}

export type StorageRuntime =
  | {
      driver: "s3";
      endpoint: string;
      region: string;
      bucket: string;
      accessKeyId: string;
      secretAccessKey: string;
      forcePathStyle: boolean;
    }
  | { driver: "local" }
  | { driver: "unconfigured" };

export function storageRuntime(): StorageRuntime {
  const endpoint = process.env.S3_ENDPOINT?.trim() ?? "";
  const region = process.env.S3_REGION?.trim() ?? "";
  const bucket = process.env.S3_BUCKET?.trim() ?? "";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() ?? "";
  if (endpoint && region && bucket && accessKeyId && secretAccessKey) {
    return {
      driver: "s3",
      endpoint,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    };
  }
  if (process.env.NODE_ENV !== "production" && process.env.STORAGE_DRIVER !== "s3") {
    return { driver: "local" };
  }
  return { driver: "unconfigured" };
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
