"use client";

import type { ReactNode } from "react";

export function CompanyFilter({ value, children }: { value: string; children: ReactNode }) {
  return (
    <select
      className="control"
      name="companyId"
      defaultValue={value}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}
      suppressHydrationWarning
    >
      {children}
    </select>
  );
}
