import { SelectOrCustomField } from "@/components/select-or-custom-field";
import { tx, type Locale } from "@/lib/i18n";

const countries = [
  { value: "대한민국", english: "South Korea" },
  { value: "베트남", english: "Vietnam" },
  { value: "중국", english: "China" },
] as const;

export function NationalityField({ locale, nationality }: { locale: Locale; nationality?: string }) {
  return (
    <SelectOrCustomField locale={locale} name="nationality" label={tx(locale, "국적", "Nationality")} required
      options={countries.map(({ value, english }) => ({ value, label: tx(locale, value, english) }))}
      defaultValue={nationality} />
  );
}
