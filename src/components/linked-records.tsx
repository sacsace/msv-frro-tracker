"use client";

import { useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

type Applicant = { id: string; companyId: string; fullName: string };
type Visa = { id: string; applicantId: string; label: string };

export function LinkedRecords({
  locale,
  companies,
  applicants,
  visas,
  defaults,
}: {
  locale: Locale;
  companies: { id: string; publicName: string }[];
  applicants: Applicant[];
  visas: Visa[];
  defaults: { companyId: string; applicantId: string; visaRecordId: string };
}) {
  const [companyId, setCompanyId] = useState(defaults.companyId);
  const [applicantId, setApplicantId] = useState(defaults.applicantId);
  const [visaId, setVisaId] = useState(defaults.visaRecordId);
  const visibleApplicants = applicants.filter((applicant) => applicant.companyId === companyId);
  const visibleVisas = visas.filter((visa) => visa.applicantId === applicantId);

  return (
    <>
      <label className="field">
        <span>{tx(locale, "회사", "Company")}</span>
        <select
          className="control"
          name="companyId"
          required
          value={companyId}
          onChange={(event) => {
            setCompanyId(event.target.value);
            setApplicantId("");
            setVisaId("");
          }}
        >
          <option value="">{tx(locale, "선택", "Select")}</option>
          {companies.map((company) => (
            <option key={company.id} value={company.id}>{company.publicName}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{tx(locale, "신청자", "Applicant")}</span>
        <select className="control" name="applicantId" required value={applicantId} onChange={(event) => { setApplicantId(event.target.value); setVisaId(""); }}>
          <option value="">{tx(locale, "선택", "Select")}</option>
          {visibleApplicants.map((applicant) => (
            <option key={applicant.id} value={applicant.id}>{applicant.fullName}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{tx(locale, "연결 비자", "Linked visa")}</span>
        <select className="control" name="visaRecordId" value={visaId} onChange={(event) => setVisaId(event.target.value)}>
          <option value="">{tx(locale, "없음", "None")}</option>
          {visibleVisas.map((visa) => (
            <option key={visa.id} value={visa.id}>{visa.label}</option>
          ))}
        </select>
      </label>
    </>
  );
}
