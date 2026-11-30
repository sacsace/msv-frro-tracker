import { setLocale } from "@/server/actions/locale";
import { AdminBackButton } from "@/components/admin-nav";
import { FeedbackPopup } from "@/components/feedback-popup";
import { tx, type Locale } from "@/lib/i18n";

export function LocaleSwitch({ locale }: { locale: Locale }) {
  return (
    <div className="flex rounded-full border border-line bg-white p-1 text-[0.8125rem]">
      {(["ko", "en"] as const).map((value) => (
        <form key={value} action={setLocale}>
          <input type="hidden" name="locale" value={value} />
          <button
            type="submit"
            aria-pressed={locale === value}
            className={`rounded-full px-3 py-1 font-semibold ${locale === value ? "bg-navy text-white" : "text-navy"}`}
          >
            {value === "ko" ? "한국어" : "English"}
          </button>
        </form>
      ))}
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p className="site-footer-company">
        Developed by <a className="font-bold hover:underline focus-visible:underline" href="https://www.msventures.in/">Minsub Ventures</a>
      </p>
    </footer>
  );
}

export function Notice({ locale, code, popup }: { locale: Locale; code?: string; popup?: boolean }) {
  if (!code) return null;
  const message =
    code === "mail-test"
      ? tx(locale, "메일 제공자가 테스트 발송 요청을 접수했습니다. 테스트 수신함을 확인해 주세요.", "The email provider accepted the test. Check the recipient inbox.")
      : code === "test"
      ? tx(locale, "테스트 발송을 처리했습니다. 테스트는 정기 알림 완료로 기록되지 않습니다.", "The test was processed. A test does not complete the scheduled notice.")
      : code === "deleted"
        ? tx(locale, "삭제했습니다.", "Deleted.")
        : tx(locale, "저장했습니다.", "Saved.");
  return popup
    ? <FeedbackPopup key={code} locale={locale} message={message} />
    : <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-900">{message}</p>;
}

export function PageHeader({
  locale,
  title,
  action,
  eyebrow,
  showBack,
}: {
  locale: Locale;
  title: string;
  action?: React.ReactNode;
  eyebrow?: string;
  showBack?: boolean;
}) {
  return (
    <div className={showBack ? "mb-1 flex items-end justify-between gap-3 pt-2" : "mb-3 flex flex-wrap items-center justify-between gap-3"}>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-blue">
          {eyebrow ?? tx(locale, "MSV 고객용 서비스", "MSV client service")}
        </p>
        <h1 className="text-xl font-bold text-navy">{title}</h1>
      </div>
      {action}
      {showBack && <AdminBackButton locale={locale} />}
    </div>
  );
}
