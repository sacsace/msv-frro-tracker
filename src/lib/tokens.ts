import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashSessionToken(secret: string, token: string): string {
  return createHash("sha256").update(`${secret}.${token}`).digest("hex");
}

export function secretsEqual(left: string, right: string): boolean {
  const leftHash = sha256(left);
  const rightHash = sha256(right);
  return timingSafeEqual(Buffer.from(leftHash), Buffer.from(rightHash));
}
