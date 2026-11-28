const EMAIL_PATTERN = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

export type RecipientRole = "CUSTOMER" | "MSV";

export type Recipient = {
  email: string;
  role: RecipientRole;
};

export function isEmailAddress(value: string): boolean {
  const email = value.trim();
  return email.length <= 320 && EMAIL_PATTERN.test(email) && !email.includes("..");
}

export function normalizeEmailList(values: string[]): { emails: string[]; invalid: string[] } {
  const emails: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const email = value.trim();
    if (!email) continue;
    if (!isEmailAddress(email)) {
      invalid.push(email);
      continue;
    }
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    emails.push(email);
  }
  return { emails, invalid };
}

export function resolveRecipients(input: {
  companyNotificationsEnabled: boolean;
  companyEmails: string[];
  overrideEmails: string[];
  msvOwnerEmail: string | null;
  defaultMsvEmail: string | null;
}): {
  customers: Recipient[];
  msv: Recipient[];
  invalid: string[];
  missingCustomerRecipient: boolean;
} {
  const invalid: string[] = [];
  let customerEmails: string[] = [];
  if (input.companyNotificationsEnabled) {
    const source = input.overrideEmails.some((value) => value.trim())
      ? input.overrideEmails
      : input.companyEmails;
    const normalized = normalizeEmailList(source);
    customerEmails = normalized.emails;
    invalid.push(...normalized.invalid);
  }

  const msvSource = input.msvOwnerEmail
    ? [input.msvOwnerEmail]
    : input.defaultMsvEmail
      ? [input.defaultMsvEmail]
      : [];
  const msvNormalized = normalizeEmailList(msvSource);
  invalid.push(...msvNormalized.invalid);

  const seen = new Set(customerEmails.map((email) => email.toLowerCase()));
  const msvEmails = msvNormalized.emails.filter((email) => {
    const key = email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    customers: customerEmails.map((email) => ({ email, role: "CUSTOMER" as const })),
    msv: msvEmails.map((email) => ({ email, role: "MSV" as const })),
    invalid,
    missingCustomerRecipient:
      input.companyNotificationsEnabled && customerEmails.length === 0,
  };
}
