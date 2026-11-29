"use client";

import { ActionForm, SubmitButton } from "@/components/form";
import { DOCUMENT_CATEGORIES } from "@/lib/domain/cases";
import { categoryLabel, tx, type Locale } from "@/lib/i18n";
import { uploadAdditionalDocument } from "@/server/actions/application";

export function AdditionalDocumentUpload({
  locale,
  csrfToken,
  applicationId,
  returnTo,
}: {
  locale: Locale;
  csrfToken: string;
  applicationId: string;
  returnTo: string;
}) {
  return (
    <ActionForm action={uploadAdditionalDocument} className="grid min-w-[14rem] gap-1.5 rounded-lg border border-line bg-canvas/60 p-2">
      <p className="text-[0.6875rem] font-bold text-navy">{tx(locale, "추가 서류 제출", "Submit additional documents")}</p>
      <input type="hidden" name="csrf" value={csrfToken} />
      <input type="hidden" name="applicationId" value={applicationId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <label className="field field-compact">
        <span>{tx(locale, "표시 제목", "Display title")}</span>
        <input
          className="control control-compact"
          name="title"
          placeholder={tx(locale, "비우면 파일명 사용", "Uses the file name if empty")}
          suppressHydrationWarning
        />
      </label>
      <label className="field field-compact">
        <span>{tx(locale, "구분", "Category")}</span>
        <select className="control control-compact" name="category" defaultValue="PREPARATION" suppressHydrationWarning>
          {DOCUMENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>{categoryLabel(locale, category)}</option>
          ))}
        </select>
      </label>
      <label className="field field-compact">
        <span>{tx(locale, "파일", "File")}</span>
        <input className="control control-compact" name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,application/pdf,image/jpeg,image/png" />
      </label>
      <label className="field field-compact">
        <span>{tx(locale, "설명", "Description")}</span>
        <input
          className="control control-compact"
          name="description"
          placeholder={tx(locale, "고객에게 보이는 안내(선택)", "Customer-visible note (optional)")}
          suppressHydrationWarning
        />
      </label>
      <p className="text-[0.6875rem] leading-4 text-muted">
        {tx(locale, "업로드한 서류는 고객 화면에 공개됩니다.", "Uploaded documents are visible on the customer screen.")}
      </p>
      <SubmitButton
        className="btn btn-small"
        label={tx(locale, "서류 업로드", "Upload document")}
        pendingLabel={tx(locale, "업로드 중", "Uploading")}
      />
    </ActionForm>
  );
}
