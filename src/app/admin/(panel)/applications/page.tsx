import { ApplicantList, type ApplicantListQuery } from "@/components/admin-applicant-list";

export const instant = false;

export default function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<ApplicantListQuery>;
}) {
  return <ApplicantList searchParams={searchParams} progress />;
}
