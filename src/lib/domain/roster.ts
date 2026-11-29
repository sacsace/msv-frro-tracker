export function compareListNo(left: string | null | undefined, right: string | null | undefined): number {
  const parse = (value: string | null | undefined): number[] => {
    if (!value?.trim()) return [Number.POSITIVE_INFINITY];
    const parts = value.trim().split(".").map((part) => Number(part));
    if (parts.some((part) => !Number.isFinite(part))) return [Number.POSITIVE_INFINITY];
    return parts;
  };
  const a = parse(left);
  const b = parse(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isRosterCompleteNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return /발급\s*완료|신청\s*완료|issued|completed/i.test(note);
}

export function formatRosterDate(iso: string | null | undefined): string {
  if (!iso) return "N/A";
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return `${year}/${month}/${day}`;
}

function normalizeRosterSearch(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function matchesRosterSearch(applicant: {
  listNo: string | null;
  fullName: string;
  englishName: string | null;
  company: { publicName: string };
}, query: string): boolean {
  const needle = normalizeRosterSearch(query).replace(/^no\.(?=\d)/, "");
  if (!needle) return true;
  if (/^\d+(?:\.\d+)*$/.test(needle)) {
    return normalizeRosterSearch(applicant.listNo ?? "") === needle;
  }
  return [applicant.fullName, applicant.englishName ?? "", applicant.company.publicName]
    .some((value) => normalizeRosterSearch(value).includes(needle));
}
