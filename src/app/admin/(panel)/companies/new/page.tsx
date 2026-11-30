import { PageHeader } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/form";
import { CompanyFields } from "@/components/company-fields";
import { getLocale } from "@/lib/locale";
import { tx } from "@/lib/i18n";
import { requireAdmin } from "@/lib/session";
import { createCompany } from "@/server/actions/company";

export const instant = false;

export default async function NewCompanyPage() {
  const [locale, session] = await Promise.all([getLocale(), requireAdmin()]);
  return (
    <div>
      <PageHeader locale={locale} title={tx(locale, "회사 등록", "Add company")} showBack />
      <ActionForm action={createCompany} className="panel grid max-w-xl gap-4 p-5">
        <input type="hidden" name="csrf" value={session.csrfToken} />
        <CompanyFields locale={locale} passwordRequired />
        <SubmitButton label={tx(locale, "저장", "Save")} pendingLabel={tx(locale, "저장 중", "Saving")} />
      </ActionForm>
    </div>
  );
}
