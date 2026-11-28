import { setLocale } from "@/server/actions/locale";
import { tx, type Locale } from "@/lib/i18n";

export function LocaleSwitch({ locale }: { locale: Locale }) {
  return (
    <div className="flex rounded-full border border-line bg-white p-1 text-sm">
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

export function SiteFooter({ locale }: { locale: Locale }) {
  return (
    <p className="text-sm leading-6 text-muted">
      {tx(
        locale,
        "본 서비스는 MSV 고객용 FRRO 업무 진행 확인 화면입니다.",
        "This is an MSV client service for checking FRRO case progress.",
      )}
    </p>
  );
}

export function Notice({ locale, code }: { locale: Locale; code?: string }) {
  if (!code) return null;
  const message =
    code === "test"
      ? tx(locale, "테스트 발송을 처리했습니다. 테스트는 정기 알림 완료로 기록되지 않습니다.", "The test was processed. A test does not complete the scheduled notice.")
      : tx(locale, "저장했습니다.", "Saved.");
  return <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-900">{message}</p>;
}

export function PageHeader({
  locale,
  title,
  action,
  eyebrow,
}: {
  locale: Locale;
  title: string;
  action?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-blue">
          {eyebrow ?? tx(locale, "MSV 고객용 서비스", "MSV client service")}
        </p>
        <h1 className="text-xl font-bold text-navy">{title}</h1>
      </div>
      {action}
    </div>
  );
}
