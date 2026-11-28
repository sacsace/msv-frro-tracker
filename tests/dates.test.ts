import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  expiryUrgency,
  isIsoDate,
  kolkataLocalToUtc,
  kolkataToday,
  reminderDate,
  utcToKolkataLocalInput,
} from "@/lib/domain/dates";

describe("calendar dates", () => {
  it("rejects impossible dates and keeps leap day", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2025-02-29")).toBe(false);
  });

  it("subtracts 45 days across month ends, year ends, and leap years", () => {
    expect(reminderDate("2026-03-17")).toBe("2026-01-31");
    expect(addDays("2026-03-31", -45)).toBe("2026-02-14");
    expect(addDays("2026-03-01", -45)).toBe("2026-01-15");
    expect(addDays("2026-01-10", -45)).toBe("2025-11-26");
    expect(addDays("2024-03-01", -45)).toBe("2024-01-16");
    expect(addDays("2024-03-16", -45)).toBe("2024-01-31");
    expect(addDays("2024-02-29", -45)).toBe("2024-01-15");
    expect(addDays("2025-03-01", -45)).toBe("2025-01-15");
    expect(daysBetween("2026-01-31", "2026-03-17")).toBe(45);
  });

  it("uses the Asia/Kolkata date boundary", () => {
    expect(kolkataToday(new Date("2026-06-15T18:29:59.000Z"))).toBe("2026-06-15");
    expect(kolkataToday(new Date("2026-06-15T18:30:00.000Z"))).toBe("2026-06-16");
    expect(kolkataToday(new Date("2026-12-31T18:29:59.000Z"))).toBe("2026-12-31");
    expect(kolkataToday(new Date("2026-12-31T18:30:00.000Z"))).toBe("2027-01-01");
  });

  it("converts Kolkata wall time to UTC and back", () => {
    const utc = kolkataLocalToUtc("2026-01-01T00:00");
    expect(utc.toISOString()).toBe("2025-12-31T18:30:00.000Z");
    expect(utcToKolkataLocalInput(utc)).toBe("2026-01-01T00:00");
  });

  it("distinguishes expired, due, and later visas", () => {
    expect(expiryUrgency(null, "2026-04-01")).toBe("none");
    expect(expiryUrgency("2026-03-31", "2026-04-01")).toBe("expired");
    expect(expiryUrgency("2026-04-01", "2026-04-01")).toBe("today");
    expect(expiryUrgency("2026-05-16", "2026-04-01")).toBe("soon");
    expect(expiryUrgency("2026-05-17", "2026-04-01")).toBe("ok");
  });
});
