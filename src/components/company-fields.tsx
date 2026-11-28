import { tx, type Locale } from "@/lib/i18n";

export function CompanyFields({
  locale,
  passwordRequired,
  company,
}: {
  locale: Locale;
  passwordRequired?: boolean;
  company?: {
    publicName: string;
    isActive: boolean;
    notificationLocale: Locale;
    notificationsEnabled: boolean;
  };
}) {
  return (
    <>
      <label className="field">
        <span>{tx(locale, "공개용 회사명", "Public company name")}</span>
        <input className="control" name="publicName" required defaultValue={company?.publicName} />
      </label>
      <label className="field">
        <span>{passwordRequired ? tx(locale, "비밀번호", "Password") : tx(locale, "새 비밀번호 (비워 두면 유지)", "New password (leave blank to keep)")}</span>
        <input className="control" name="password" type="password" minLength={passwordRequired ? 10 : undefined} required={passwordRequired} autoComplete="new-password" />
      </label>
      <label className="field">
        <span>{tx(locale, "알림 언어", "Notice language")}</span>
        <select className="control" name="notificationLocale" defaultValue={company?.notificationLocale ?? "ko"}>
          <option value="ko">한국어</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm"><input name="isActive" type="checkbox" defaultChecked={company?.isActive ?? true} /> {tx(locale, "접속 활성화", "Access enabled")}</label>
      <label className="flex items-center gap-2 text-sm"><input name="notificationsEnabled" type="checkbox" defaultChecked={company?.notificationsEnabled ?? true} /> {tx(locale, "이메일 알림 사용", "Email notices enabled")}</label>
    </>
  );
}
