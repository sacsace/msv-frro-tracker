"use client";

import { useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

export function SelectOrCustomField({
  locale, name, label, options, defaultValue = "", required = false, className = "",
}: {
  locale: Locale;
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaultValue?: string;
  required?: boolean;
  className?: string;
}) {
  const hasPreset = options.some(({ value }) => value === defaultValue);
  const [selection, setSelection] = useState(hasPreset ? defaultValue : defaultValue ? "__custom__" : "");
  const [customValue, setCustomValue] = useState(hasPreset ? "" : defaultValue);
  const custom = selection === "__custom__";

  return (
    <div className={`grid gap-2 ${className}`}>
      <label className="field">
        <span>{label}</span>
        <select
          className="control"
          name={custom ? undefined : name}
          value={selection}
          onChange={(event) => setSelection(event.target.value)}
          required={required}
        >
          <option value="" disabled={required}>{tx(locale, "선택", "Select")}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          <option value="__custom__">{tx(locale, "직접 입력", "Enter manually")}</option>
        </select>
      </label>
      {custom && (
        <label className="field">
          <span>{tx(locale, "직접 입력", "Enter manually")} ({label})</span>
          <input className="control" name={name} value={customValue}
            onChange={(event) => setCustomValue(event.target.value)}
            maxLength={120} required />
        </label>
      )}
    </div>
  );
}
