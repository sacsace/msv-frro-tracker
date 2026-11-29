"use client";

import { ActionForm, SubmitButton } from "@/components/form";
import { CASE_STATUSES, PROGRESS_STAGES, type CaseStatus, type ProgressStage } from "@/lib/domain/cases";
import { stageLabel, statusLabel, tx, type Locale } from "@/lib/i18n";
import { quickUpdateApplicationStatus } from "@/server/actions/application";

export function StatusQuickUpdate({
  locale,
  csrfToken,
  applicationId,
  stage,
  status,
  returnTo,
}: {
  locale: Locale;
  csrfToken: string;
  applicationId: string;
  stage: ProgressStage;
  status: CaseStatus;
  returnTo: string;
}) {
  return (
    <ActionForm action={quickUpdateApplicationStatus} className="grid min-w-[14rem] gap-1.5">
      <input type="hidden" name="csrf" value={csrfToken} />
      <input type="hidden" name="applicationId" value={applicationId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <label className="field field-compact">
        <span className="sr-only">{tx(locale, "진행 단계", "Stage")}</span>
        <select className="control control-compact" name="stage" defaultValue={stage} aria-label={tx(locale, "진행 단계", "Stage")} suppressHydrationWarning>
          {PROGRESS_STAGES.map((value) => (
            <option key={value} value={value}>{stageLabel(locale, value)}</option>
          ))}
        </select>
      </label>
      <label className="field field-compact">
        <span className="sr-only">{tx(locale, "상태", "Status")}</span>
        <select className="control control-compact" name="status" defaultValue={status} aria-label={tx(locale, "상태", "Status")} suppressHydrationWarning>
          {CASE_STATUSES.map((value) => (
            <option key={value} value={value}>{statusLabel(locale, value)}</option>
          ))}
        </select>
      </label>
      <label className="field field-compact">
        <span className="sr-only">{tx(locale, "변경 메모", "Change note")}</span>
        <input
          className="control control-compact"
          name="note"
          suppressHydrationWarning
          placeholder={tx(locale, "변경 메모(선택)", "Change note (optional)")}
        />
      </label>
      <SubmitButton
        className="btn btn-small"
        label={tx(locale, "상태 저장", "Save status")}
        pendingLabel={tx(locale, "저장 중", "Saving")}
      />
    </ActionForm>
  );
}
