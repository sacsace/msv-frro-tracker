import { SelectOrCustomField } from "@/components/select-or-custom-field";
import { tx, type Locale } from "@/lib/i18n";

const visaTypes = [
  "Employment Visa (E2)",
  "Employment Dependent Visa (E-2X)",
  "e-Production Investment Visa (e-B4)",
  "Foreign Student Visa (F)",
  "Business Visa",
].map((value) => ({ value, label: value }));

export function VisaTypeField({ locale, visaType, required }: { locale: Locale; visaType?: string | null; required?: boolean }) {
  return (
    <SelectOrCustomField locale={locale} name="visaType" label={tx(locale, "비자 종류", "Visa type")}
      options={visaTypes} defaultValue={visaType ?? ""} required={required} className="sm:col-span-2" />
  );
}
