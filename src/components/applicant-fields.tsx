import { NationalityField } from "@/components/nationality-field";
import { tx, type Locale } from "@/lib/i18n";

export function ApplicantFields({
  locale,
  defaults,
  compact = false,
  registration = false,
}: {
  locale: Locale;
  compact?: boolean;
  registration?: boolean;
  defaults?: {
    fullName?: string;
    englishName?: string | null;
    passportNumber?: string | null;
    nationality?: string;
    rosterNote?: string | null;
  };
}) {
  return (
    <>
      <label className="field">
        <span>{tx(locale, "이름 (한글)", "Name (Korean)")}</span>
        <input className="control" name="fullName" required defaultValue={defaults?.fullName ?? ""} />
      </label>
      <label className="field">
        <span>{tx(locale, "이름 (영문)", "Name (English)")}</span>
        <input className="control" name="englishName" required={registration} defaultValue={defaults?.englishName ?? ""} />
      </label>
      <label className="field">
        <span>{tx(locale, "여권번호", "Passport number")}</span>
        <input className="control" name="passportNumber" maxLength={40} required={registration} defaultValue={defaults?.passportNumber ?? ""} />
      </label>
      <NationalityField locale={locale} nationality={defaults?.nationality} />
      <label className={compact ? "field sm:col-span-2" : "field"}>
        <span>{tx(locale, "비고", "Note")}</span>
        <textarea className={compact ? "control min-h-14" : "control min-h-24"} rows={compact ? 2 : undefined} name="rosterNote" defaultValue={defaults?.rosterNote ?? ""} />
      </label>
    </>
  );
}
