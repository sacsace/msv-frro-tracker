import { redirect } from "next/navigation";
import { ApplicantList, type ApplicantListQuery } from "@/components/admin-applicant-list";

export const instant = false;

export default async function ApplicantsPage({
  searchParams,
}: {
  searchParams: Promise<ApplicantListQuery>;
}) {
  const query = await searchParams;
  if (query.view === "cases" || query.view === "archived" || query.archived === "yes") {
    const filters = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      const first = Array.isArray(value) ? value[0] : value;
      if (first && !(key === "view" && first === "cases")) filters.set(key, first);
    }
    redirect(`/admin/applications${filters.size ? `?${filters}` : ""}`);
  }
  return <ApplicantList searchParams={searchParams} />;
}
