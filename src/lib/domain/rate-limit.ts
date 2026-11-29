export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LIMIT_PER_SUBJECT = 5;
export const LOGIN_LIMIT_PER_IP = 30;
const ADMIN_LOGIN_LIMIT = 50;

export type LoginAttemptSample = {
  subject: string;
  ipAddress: string;
  createdAtMs: number;
};

export function loginBlocked(input: {
  subject: string;
  ipAddress: string;
  nowMs: number;
  attempts: LoginAttemptSample[];
  scope?: "admin";
}): { blocked: boolean; scope: "subject" | "ip" | null } {
  const subjectLimit = input.scope === "admin" ? ADMIN_LOGIN_LIMIT : LOGIN_LIMIT_PER_SUBJECT;
  const ipLimit = input.scope === "admin" ? ADMIN_LOGIN_LIMIT : LOGIN_LIMIT_PER_IP;
  const recent = input.attempts.filter((attempt) => input.nowMs - attempt.createdAtMs < LOGIN_WINDOW_MS);
  const subjectCount = recent.filter(
    (attempt) => attempt.subject === input.subject && attempt.ipAddress === input.ipAddress,
  ).length;
  if (subjectCount >= subjectLimit) return { blocked: true, scope: "subject" };
  const ipCount = recent.filter((attempt) => attempt.ipAddress === input.ipAddress).length;
  if (ipCount >= ipLimit) return { blocked: true, scope: "ip" };
  return { blocked: false, scope: null };
}
