export function companyListReturnTo(value: string | null | undefined): string {
  const list = "/admin/companies";
  if (!value?.startsWith(list + "?")) return list;
  const input = new URLSearchParams(value.slice(list.length + 1));
  const filters = new URLSearchParams();
  for (const key of ["q", "sort", "direction"]) {
    const item = input.get(key);
    if (item) filters.set(key, item);
  }
  return filters.size ? list + "?" + filters.toString() : list;
}
