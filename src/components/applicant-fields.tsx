import { tx, type Locale } from "@/lib/i18n";

export function ApplicantFields({
  locale,
  defaults,
}: {
  locale: Locale;
  defaults?: {
    listNo?: string | null;
    fullName?: string;
    englishName?: string | null;
    nationality?: string;
    rosterNote?: string | null;
  };
}) {
  return (
    <>
      <label className="field">
        <span>No.</span>
        <input className="control" name="listNo" defaultValue={defaults?.listNo ?? ""} placeholder="1 / 2.1" />
      </label>
      <label className="field">
        <span>{tx(locale, "이름 (한글)", "Name (Korean)")}</span>
        <input className="control" name="fullName" required defaultValue={defaults?.fullName ?? ""} />
      </label>
      <label className="field">
        <span>{tx(locale, "이름 (영문)", "Name (English)")}</span>
        <input className="control" name="englishName" defaultValue={defaults?.englishName ?? ""} />
      </label>
      <label className="field">
        <span>{tx(locale, "국적", "Nationality")}</span>
        <input className="control" name="nationality" required defaultValue={defaults?.nationality ?? ""} />
      </label>
      <label className="field">
        <span>{tx(locale, "비고", "Note")}</span>
        <textarea className="control min-h-24" name="rosterNote" defaultValue={defaults?.rosterNote ?? ""} />
      </label>
    </>
  );
}
