import "server-only";
import { connection } from "next/server";

/** Request-time clock. Call before Date.now() in Server Components to avoid prerender instability. */
export async function requestNowMs(): Promise<number> {
  await connection();
  return Date.now();
}

export async function requestNow(): Promise<Date> {
  return new Date(await requestNowMs());
}
