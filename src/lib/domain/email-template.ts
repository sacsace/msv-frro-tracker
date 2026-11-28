export type TemplateLocale = "ko" | "en";
export type TemplateKind = "SCHEDULED" | "CATCHUP" | "TEST" | "MANUAL";

export type ReminderContentInput = {
  locale: TemplateLocale;
  kind: TemplateKind;
  companyName: string;
  applicantName: string;
  visaType: string | null;
  expiresOnLabel: string;
  daysRemaining: number;
  msvContactName: string | null;
  msvContactEmail: string | null;
  loginUrl: string;
};

export type ReminderContent = {
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function remainingLabel(locale: TemplateLocale, days: number): string {
  if (locale === "ko") {
    if (days < 0) return `만료일이 ${Math.abs(days)}일 지났습니다`;
    if (days === 0) return "만료일이 오늘입니다";
    return `만료일까지 ${days}일 남았습니다`;
  }
  if (days < 0) return `The expiry date passed ${Math.abs(days)} day${days === -1 ? "" : "s"} ago`;
  if (days === 0) return "The expiry date is today";
  return `${days} day${days === 1 ? "" : "s"} remain until the expiry date`;
}

export function buildReminderContent(input: ReminderContentInput): ReminderContent {
  const testPrefix = input.kind === "TEST" ? "[TEST] " : "";
  const subjectBase =
    input.locale === "ko"
      ? input.daysRemaining < 0
        ? `${input.applicantName} 님 비자 만료일 경과 안내`
        : input.daysRemaining === 45
          ? `${input.applicantName} 님 비자 만료 45일 전 안내`
          : input.daysRemaining === 0
            ? `${input.applicantName} 님 비자 만료일 안내`
            : `${input.applicantName} 님 비자 만료 ${input.daysRemaining}일 전 안내`
      : input.daysRemaining < 0
        ? `Visa expiry date has passed for ${input.applicantName}`
        : input.daysRemaining === 45
          ? `Visa expiry notice for ${input.applicantName}: 45 days remaining`
          : input.daysRemaining === 0
            ? `Visa expiry date notice for ${input.applicantName}`
            : `Visa expiry notice for ${input.applicantName}: ${input.daysRemaining} days remaining`;
  const subject = `${testPrefix}[MSV FRRO Tracker] ${subjectBase}`;

  const contact =
    input.locale === "ko"
      ? input.msvContactName
        ? `${input.msvContactName}${input.msvContactEmail ? ` (${input.msvContactEmail})` : ""}`
        : input.msvContactEmail
          ? `MSV 알림 담당 (${input.msvContactEmail})`
          : "MSV 담당자"
      : input.msvContactName
        ? `${input.msvContactName}${input.msvContactEmail ? ` (${input.msvContactEmail})` : ""}`
        : input.msvContactEmail
          ? `MSV notifications (${input.msvContactEmail})`
          : "the MSV team";

  const visaLine =
    input.locale === "ko"
      ? `비자 종류: ${input.visaType?.trim() || "등록되지 않음"}`
      : `Visa type: ${input.visaType?.trim() || "Not recorded"}`;

  const paragraphs =
    input.locale === "ko"
      ? [
          "이 메일은 비자 만료일에 대한 사전 안내입니다. 연장 가능 여부나 법정 신청 기한을 자동으로 판단한 내용이 아닙니다.",
          `회사: ${input.companyName}`,
          `신청자: ${input.applicantName}`,
          visaLine,
          `비자 만료일: ${input.expiresOnLabel}`,
          remainingLabel("ko", input.daysRemaining),
          `연장 필요 여부와 준비 사항은 MSV 담당자에게 확인해 주세요. 담당: ${contact}`,
          `MSV FRRO Tracker: ${input.loginUrl}`,
          input.kind === "MANUAL" ? "이 메일은 관리자가 수신자와 내용을 확인한 뒤 다시 발송한 안내입니다." : "",
          input.kind === "CATCHUP" ? "예정된 안내 시점에 발송되지 않아 남은 일수를 기준으로 보완 안내를 드립니다." : "",
        ]
      : [
          "This message is advance notice of a visa expiry date. It does not decide whether an extension is available or state a statutory filing deadline.",
          `Company: ${input.companyName}`,
          `Applicant: ${input.applicantName}`,
          visaLine,
          `Visa expiry date: ${input.expiresOnLabel}`,
          remainingLabel("en", input.daysRemaining),
          `Please confirm with the MSV officer whether an extension is needed and what should be prepared. Contact: ${contact}`,
          `MSV FRRO Tracker: ${input.loginUrl}`,
          input.kind === "MANUAL" ? "An administrator reviewed the recipients and content before sending this notice again." : "",
          input.kind === "CATCHUP"
            ? "The original reminder date was missed, so this follow-up uses the actual number of days remaining."
            : "",
        ];

  const text = paragraphs.filter(Boolean).join("\n");
  const html = `<!doctype html><html lang="${input.locale}"><body style="font-family:sans-serif;color:#122033;line-height:1.55">${paragraphs
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("")}</body></html>`;

  return { subject, text, html };
}
