import { connection } from "next/server";
import { getPrisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    const db = getPrisma();
    await Promise.all([
      db.mailSettings.findFirst({ select: { id: true } }),
      db.applicant.findFirst({ select: { passportNumber: true } }),
      db.visaRecord.findFirst({ select: { startsOn: true } }),
    ]);
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
