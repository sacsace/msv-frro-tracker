import { SelectOrCustomField } from "@/components/select-or-custom-field";
import { tx, visaTypeLabel, type Locale } from "@/lib/i18n";

const visaTypes = [
  "Employment Visa (E1)",
  "Employment Dependent Visa (E-1X)",
  "Employment Visa (E2)",
  "Employment Dependent Visa (E-2X)",
  "e-Production Investment Visa (e-B4)",
  "Foreign Student Visa (F)",
  "Business Visa (B1)",
  "Business Owner Dependent Visa (B-1X)",
  "Business Visa (B2)",
  "Business Visa (B3)",
  "Business Visa (B4)",
  "Business Visa",
];

export function VisaTypeField({ locale, visaType, required }: { locale: Locale; visaType?: string | null; required?: boolean }) {
  const storedLabel = visaTypeLabel(locale, visaType);
  const options = visaTypes.map((value) => {
    const label = visaTypeLabel(locale, value);
    return { value: visaType && label === storedLabel ? visaType : value, label };
  });

  return (
    <SelectOrCustomField locale={locale} name="visaType" label={tx(locale, "비자 종류", "Visa type")}
      options={options} defaultValue={visaType ?? ""} required={required} className="sm:col-span-2" />
  );
}
