"use client";

import { useState } from "react";
import { tx, type Locale } from "@/lib/i18n";

type Applicant = { id: string; companyId: string; fullName: string; englishName: string | null };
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
  const [applicantSearch, setApplicantSearch] = useState("");
  const query = applicantSearch.trim().normalize("NFC").toLowerCase();
  const companyApplicants = applicants.filter((applicant) => applicant.companyId === companyId);
  const matchingApplicants = companyApplicants.filter(({ fullName, englishName }) =>
    [fullName, englishName].some((name) => name?.normalize("NFC").toLowerCase().includes(query)),
  );
  const selectedApplicant = companyApplicants.find((applicant) => applicant.id === applicantId);
  const visibleApplicants = selectedApplicant && !matchingApplicants.includes(selectedApplicant)
    ? [selectedApplicant, ...matchingApplicants]
    : matchingApplicants;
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
            setApplicantSearch("");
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
        <span>{tx(locale, "신청자 검색", "Search applicants")}</span>
        <input
          className="control"
          type="search"
          value={applicantSearch}
          disabled={!companyId}
          placeholder={tx(locale, "한글 또는 영문 이름", "Korean or English name")}
          onChange={(event) => setApplicantSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        />
      </label>
      {companyId && matchingApplicants.length === 0 && (
        <p role="status" className="text-sm text-muted">
          {query
            ? tx(locale, "검색 결과가 없습니다.", "No matching applicants.")
            : tx(locale, "이 회사에 등록된 신청자가 없습니다.", "This company has no registered applicants.")}
        </p>
      )}
      <label className="field">
        <span>{tx(locale, "신청자", "Applicant")}</span>
        <select className="control" name="applicantId" required value={applicantId} onChange={(event) => { setApplicantId(event.target.value); setVisaId(""); }}>
          <option value="">{tx(locale, "선택", "Select")}</option>
          {visibleApplicants.map((applicant) => (
            <option key={applicant.id} value={applicant.id}>{applicant.fullName}{applicant.englishName && applicant.englishName !== applicant.fullName ? ` · ${applicant.englishName}` : ""}</option>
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
