export const KOLKATA_TIME_ZONE = "Asia/Kolkata";
export const VISA_REMINDER_LEAD_DAYS = 45;
const KOLKATA_OFFSET_MINUTES = 5 * 60 + 30;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function addDays(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate) || !Number.isInteger(days)) {
    throw new Error("Invalid date calculation");
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  if (!isIsoDate(fromIso) || !isIsoDate(toIso)) {
    throw new Error("Invalid date calculation");
  }
  const from = Date.parse(`${fromIso}T00:00:00.000Z`);
  const to = Date.parse(`${toIso}T00:00:00.000Z`);
  return Math.round((to - from) / 86_400_000);
}

export function kolkataToday(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KOLKATA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  const iso = `${year}-${month}-${day}`;
  if (!isIsoDate(iso)) throw new Error("Could not resolve Asia/Kolkata date");
  return iso;
}

export function reminderDate(expiresOn: string): string {
  return addDays(expiresOn, -VISA_REMINDER_LEAD_DAYS);
}

export function dateToUtcNoon(isoDate: string): Date {
  if (!isIsoDate(isoDate)) throw new Error("Invalid date");
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function utcDateToIso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Interprets a datetime-local value as Asia/Kolkata wall time and returns UTC. */
export function kolkataLocalToUtc(local: string): Date {
  const match = LOCAL_DATE_TIME.exec(local);
  if (!match) throw new Error("Invalid date time");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour > 23 || minute > 59 || !isIsoDate(`${match[1]}-${match[2]}-${match[3]}`)) {
    throw new Error("Invalid date time");
  }
  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute) - KOLKATA_OFFSET_MINUTES * 60_000;
  return new Date(utcMs);
}

export function utcToKolkataLocalInput(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KOLKATA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return `${pick("year")}-${pick("month")}-${pick("day")}T${hour}:${pick("minute")}`;
}

export function formatIsoDate(isoDate: string, locale: "ko" | "en"): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-GB", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatKolkataDateTime(value: Date, locale: "ko" | "en"): string {
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-GB", {
    timeZone: KOLKATA_TIME_ZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
}

export type ExpiryUrgency = "none" | "ok" | "soon" | "today" | "expired";

export function expiryUrgency(expiresOn: string | null, today: string): ExpiryUrgency {
  if (!expiresOn) return "none";
  const remaining = daysBetween(today, expiresOn);
  if (remaining < 0) return "expired";
  if (remaining === 0) return "today";
  if (remaining <= VISA_REMINDER_LEAD_DAYS) return "soon";
  return "ok";
}
