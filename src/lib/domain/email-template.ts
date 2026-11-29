import { visaTypeLabel } from "@/lib/i18n";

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


  const korean = input.locale === "ko";
  const visa = visaTypeLabel(input.locale, input.visaType?.trim()) || (korean ? "등록되지 않음" : "Not recorded");
  const remaining = remainingLabel(input.locale, input.daysRemaining);
  const labels = korean
    ? ["회사", "신청자", "비자 종류", "비자 만료일", "남은 기간", "MSV 담당"]
    : ["Company", "Applicant", "Visa type", "Visa expiry", "Time remaining", "MSV contact"];
  const values = [input.companyName, input.applicantName, visa, input.expiresOnLabel, remaining, contact];
  const heading = korean ? "비자 갱신 안내" : "Visa renewal notice";
  const action = korean ? "신청 현황 확인" : "View application status";
  const note = korean
    ? "이 메일은 비자 만료일에 대한 사전 안내입니다. 연장 가능 여부나 법정 신청 기한을 자동으로 판단한 내용이 아닙니다."
    : "This message is advance notice of a visa expiry date. It does not decide whether an extension is available or state a statutory filing deadline.";
  const instructions = korean
    ? "연장이 필요하거나 이미 신청을 진행하셨다면 MSV 담당자에게 알려 주세요. 필요한 서류와 진행 일정을 확인해 드리겠습니다."
    : "If you need an extension or have already applied, please contact the MSV officer so we can confirm the documents and next steps.";
  const followup = input.kind === "CATCHUP"
    ? korean
      ? "시스템에서 진행 중인 관련 신청이 확인되지 않아 안내드립니다."
      : "The system shows no related application in progress."
    : input.kind === "MANUAL"
      ? korean
        ? "관리자가 수신자와 내용을 확인한 뒤 다시 발송한 안내입니다."
        : "An administrator reviewed the recipients and content before sending this notice again."
      : "";
  const loginUrl = /^https?:\/\/[^\s]+$/i.test(input.loginUrl) ? input.loginUrl : "";
  const text = [
    testPrefix + heading,
    ...labels.map((label, index) => `${label}: ${values[index]}`),
    followup,
    instructions,
    loginUrl ? `${action}: ${loginUrl}` : "",
    note,
    "Minsub Ventures",
  ].filter(Boolean).join("\n");

  const rows = labels.map((label, index) => `
    <tr>
      <th scope="row" align="left" width="32%" style="border-bottom:1px solid #d9e2ec;padding:13px 0;color:#52657a;font-size:13px;font-weight:500;vertical-align:top">${escapeHtml(label)}</th>
      <td style="border-bottom:1px solid #d9e2ec;padding:13px 0 13px 10px;color:#152d45;font-size:15px;vertical-align:top;overflow-wrap:anywhere;${index === 3 || index === 4 ? "font-weight:700" : ""}">${escapeHtml(values[index])}</td>
    </tr>`).join("");
  const html = `<!doctype html>
<html lang="${input.locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#dce6ec;color:#152d45;font-family:Arial,'Malgun Gothic','Apple SD Gothic Neo',sans-serif;line-height:1.5">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#dce6ec" style="border-collapse:collapse;background-color:#dce6ec">
    <tr><td align="center" style="padding:28px 12px">
      <!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:600px;border-collapse:collapse;background-color:#ffffff">
        <tr><td style="padding:28px 26px 0">
          <p style="margin:0 0 8px;color:#52657a;font-size:11px;font-weight:700;letter-spacing:1.1px">MSV FRRO Tracker System</p>
          <h1 style="margin:0 0 16px;color:#152d45;font-size:27px;font-weight:700;line-height:1.25">${escapeHtml(testPrefix + heading)}</h1>
          <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border-top:2px solid #152d45">
            ${rows}
          </table>
        </td></tr>
        <tr><td style="padding:20px 26px 24px;font-size:14px;color:#2f4156">
          ${followup ? `<p style="margin:0 0 10px">${escapeHtml(followup)}</p>` : ""}
          <p style="margin:0 0 16px">${escapeHtml(instructions)}</p>
          ${loginUrl ? `<p style="margin:0 0 18px"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;background-color:#152d45;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:10px 15px;border-radius:4px">${escapeHtml(action)}</a></p>` : ""}
          <p style="margin:0;color:#52657a;font-size:12px">${escapeHtml(note)}</p>
        </td></tr>
        <tr><td style="padding:14px 26px;border-top:1px solid #d9e2ec;color:#52657a;font-size:12px">Minsub Ventures</td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
