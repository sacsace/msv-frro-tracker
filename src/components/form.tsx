"use client";

import { useFormStatus } from "react-dom";
import { useActionState } from "react";
import type { FormState } from "@/lib/form-state";
import type { Locale } from "@/lib/i18n";
import { FeedbackPopup } from "@/components/feedback-popup";

export function ActionForm({
  action,
  children,
  className,
  footer,
  popupLocale,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  footer?: React.ReactNode;
  popupLocale?: Locale;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const errorMessage = state.error && !popupLocale ? (
    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-900">
      {state.error}
    </p>
  ) : null;
  return (
    <form action={formAction} className={className}>
      {footer ? null : errorMessage}
      {children}
      {footer && (
        <div className="col-span-full flex flex-wrap items-center gap-3">
          {footer}
          {errorMessage}
        </div>
      )}
      {popupLocale && state.error && !pending && <FeedbackPopup key={state.error} locale={popupLocale} message={state.error} error />}
    </form>
  );
}

export function SubmitButton({
  label,
  pendingLabel,
  className = "btn",
}: {
  label: string;
  pendingLabel: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}
