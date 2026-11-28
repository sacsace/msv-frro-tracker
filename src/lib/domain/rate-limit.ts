export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LIMIT_PER_SUBJECT = 5;
export const LOGIN_LIMIT_PER_IP = 30;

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
}): { blocked: boolean; scope: "subject" | "ip" | null } {
  const recent = input.attempts.filter((attempt) => input.nowMs - attempt.createdAtMs < LOGIN_WINDOW_MS);
  const subjectCount = recent.filter(
    (attempt) => attempt.subject === input.subject && attempt.ipAddress === input.ipAddress,
  ).length;
  if (subjectCount >= LOGIN_LIMIT_PER_SUBJECT) return { blocked: true, scope: "subject" };
  const ipCount = recent.filter((attempt) => attempt.ipAddress === input.ipAddress).length;
  if (ipCount >= LOGIN_LIMIT_PER_IP) return { blocked: true, scope: "ip" };
  return { blocked: false, scope: null };
}
