"use client";

import { useMemo, useState } from "react";
import { customerLogin } from "@/server/actions/auth";
import { ActionForm, SubmitButton } from "@/components/form";
import { tx, type Locale } from "@/lib/i18n";

export function CustomerLoginForm({
  locale,
  companies,
}: {
  locale: Locale;
  companies: { id: string; publicName: string }[];
}) {
  const [query, setQuery] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return companies.filter((company) => company.publicName.toLowerCase().includes(needle)).slice(0, 30);
  }, [companies, query]);
  const selected = companies.find((company) => company.id === companyId);

  function choose(id: string, name: string) {
    setCompanyId(id);
    setQuery(name);
    setOpen(false);
  }

  return (
    <ActionForm action={customerLogin} className="grid gap-4">
      <label className="field">
        <span>{tx(locale, "회사", "Company")}</span>
        <input type="hidden" name="companyId" value={companyId} />
        <input
          className="control"
          role="combobox"
          aria-expanded={open}
          aria-controls="company-listbox"
          aria-autocomplete="list"
          value={query}
          placeholder={tx(locale, "회사명을 검색하세요", "Search for a company")}
          suppressHydrationWarning
          onChange={(event) => {
            setQuery(event.target.value);
            setCompanyId("");
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive((current) => Math.min(current + 1, Math.max(matches.length - 1, 0)));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((current) => Math.max(current - 1, 0));
            } else if (event.key === "Enter" && open && matches[active]) {
              event.preventDefault();
              choose(matches[active].id, matches[active].publicName);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
      </label>
      {open ? (
        <ul id="company-listbox" role="listbox" className="max-h-56 overflow-auto rounded-xl border border-line bg-white">
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">{tx(locale, "해당하는 회사가 없습니다.", "No matching company.")}</li>
          ) : (
            matches.map((company, index) => (
              <li key={company.id} role="option" aria-selected={company.id === companyId}>
                <button
                  type="button"
                  className={`block w-full px-3 py-2 text-left ${index === active ? "bg-canvas" : ""}`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(company.id, company.publicName);
                  }}
                >
                  {company.publicName}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
      <p className="text-sm text-muted">
        {selected
          ? tx(locale, `선택된 회사: ${selected.publicName}`, `Selected company: ${selected.publicName}`)
          : tx(locale, "목록에서 회사를 선택해 주세요.", "Choose a company from the list.")}
      </p>
      <label className="field">
        <span>{tx(locale, "비밀번호", "Password")}</span>
        <input className="control" name="password" type="password" autoComplete="current-password" required suppressHydrationWarning />
      </label>
      <SubmitButton label={tx(locale, "로그인", "Sign in")} pendingLabel={tx(locale, "확인 중", "Checking")} />
    </ActionForm>
  );
}
