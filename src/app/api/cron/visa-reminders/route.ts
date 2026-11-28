import { secretsEqual } from "@/lib/tokens";
import { cronSecret } from "@/lib/env";
import { runVisaReminders } from "@/server/reminders";

export const instant = false;

async function run(request: Request): Promise<Response> {
  let expected = "";
  try {
    expected = cronSecret();
  } catch {
    return Response.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : request.headers.get("x-cron-secret") ?? "";
  if (!provided || !secretsEqual(provided, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const report = await runVisaReminders();
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  return run(request);
}

export async function GET(request: Request) {
  return run(request);
}
