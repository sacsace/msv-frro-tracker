"use client";

import { useActionState, useState } from "react";
import { tx, type Locale } from "@/lib/i18n";
import { setVisaNotifications } from "@/server/actions/notifications";

type VisaNotice = { id: string; label: string; enabled: boolean };

export function VisaNoticeSelection({ locale, companyId, csrf, visas }: {
  locale: Locale;
  companyId: string;
  csrf: string;
  visas: VisaNotice[];
}) {
  const [selection, setSelection] = useState<string[]>([]);
  const selected = new Set(selection);
  const [state, action, pending] = useActionState(setVisaNotifications, {});

  if (!visas.length) return <p className="text-sm text-muted">{tx(locale, "설정할 비자가 없습니다.", "No visas to configure.")}</p>;

  const allSelected = selected.size === visas.length;
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="companyId" value={companyId} />
      {state.error && <p role="alert" className="text-sm text-rose-900">{state.error}</p>}
      <fieldset disabled={pending} className="grid gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-3">
          <label className="inline-flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={allSelected}
              ref={(node) => { if (node) node.indeterminate = selected.size > 0 && !allSelected; }}
              onChange={(event) => setSelection(event.target.checked ? visas.map(({ id }) => id) : [])} />
            {tx(locale, "현재 목록 전체 선택", "Select all in this list")}
          </label>
          <span aria-live="polite" className="text-sm text-muted">{tx(locale, `${selected.size} / ${visas.length}건 선택`, `${selected.size} of ${visas.length} selected`)}</span>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <button className="btn btn-small" type="submit" name="operation" value="enable" disabled={!selected.size}>{tx(locale, "선택한 알림 켜기", "Enable selected")}</button>
            <button className="btn btn-secondary btn-small" type="submit" name="operation" value="disable" disabled={!selected.size}>{tx(locale, "선택한 알림 끄기", "Disable selected")}</button>
          </div>
        </div>
        <ul className="grid divide-y divide-slate-200">
          {visas.map(({ id, label, enabled }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input type="checkbox" name="visaId" value={id} checked={selected.has(id)} onChange={(event) => {
                  const checked = event.target.checked;
                  setSelection((current) => checked ? [...current, id] : current.filter((value) => value !== id));
                }} />
                <span className="break-words">{label}</span>
              </label>
              <span className={enabled ? "badge badge-green" : "badge badge-slate"}>{enabled ? tx(locale, "알림 켜짐", "Enabled") : tx(locale, "알림 꺼짐", "Disabled")}</span>
              <button className="btn btn-secondary btn-small" type="submit" name="operation" value={`${enabled ? "disable" : "enable"}:${id}`}>
                {enabled ? tx(locale, "알림 끄기", "Disable") : tx(locale, "알림 켜기", "Enable")}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
    </form>
  );
}
