import { describe, expect, it } from "vitest";
import { compareListNo, formatRosterDate, isRosterCompleteNote, matchesRosterSearch } from "@/lib/domain/roster";

describe("roster helpers", () => {
  it("sorts family list numbers", () => {
    const values = ["3.2", "1", "2.1", "10", "2", null];
    expect([...values].sort(compareListNo)).toEqual(["1", "2", "2.1", "3.2", "10", null]);
  });

  it("searches names, companies, and exact roster numbers", () => {
    const applicant = { listNo: "2.1", fullName: "김민수", englishName: "Min Soo Kim", company: { publicName: "Sample India" } };
    for (const query of ["김 민수", "MINSOOKIM", "sample   India", "No. ２.１", ""]) {
      expect(matchesRosterSearch(applicant, query)).toBe(true);
    }
    for (const query of ["2", "21", "someone else"]) {
      expect(matchesRosterSearch(applicant, query)).toBe(false);
    }
  });

  it("formats dates like the spreadsheet", () => {
    expect(formatRosterDate("2026/08/13".replaceAll("/", "-"))).toBe("2026/08/13");
    expect(formatRosterDate(null)).toBe("N/A");
  });

  it("marks completed FRRO notes", () => {
    expect(isRosterCompleteNote("FRRO 발급 완료")).toBe(true);
    expect(isRosterCompleteNote("동반 가족")).toBe(false);
  });
});
