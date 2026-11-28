import type { CaseStatus } from "@/lib/domain/cases";
import { isCustomerAction } from "@/lib/domain/cases";
import { expiryUrgency } from "@/lib/domain/dates";
import { statusLabel, tx, type Locale } from "@/lib/i18n";

export function StatusBadge({ locale, status }: { locale: Locale; status: CaseStatus }) {
  const tone = status === "REJECTED" ? "rose" : status === "CANCELLED" || status === "ON_HOLD" ? "slate" : isCustomerAction(status) ? "amber" : "blue";
  return <span className={`badge badge-${tone}`}>{statusLabel(locale, status)}</span>;
}

export function ExpiryBadge({
  locale,
  expiresOn,
  today,
}: {
  locale: Locale;
  expiresOn: string | null;
  today: string;
}) {
  const urgency = expiryUrgency(expiresOn, today);
  if (urgency === "none") return <span className="badge badge-slate">{tx(locale, "만료일 없음", "No expiry date")}</span>;
  if (urgency === "expired") return <span className="badge badge-rose">{tx(locale, "만료", "Expired")}</span>;
  if (urgency === "today") return <span className="badge badge-rose">{tx(locale, "만료일 당일", "Expires today")}</span>;
  if (urgency === "soon") return <span className="badge badge-amber">{tx(locale, "만료 임박", "Expiring soon")}</span>;
  return <span className="badge badge-green">{tx(locale, "유효", "Valid")}</span>;
}
