import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { emailRuntime } from "@/lib/env";
import { classifyProviderResponse, type ProviderOutcome } from "@/lib/domain/reminders";

export type OutboundEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
};

export type SendEmailResult = {
  outcome: ProviderOutcome | "previewed" | "blocked";
  providerMessageId: string | null;
  errorSummary: string | null;
};

function truncate(value: string): string {
  return value.replace(/\s+/g, " ").slice(0, 300);
}

export async function sendEmail(message: OutboundEmail): Promise<SendEmailResult> {
  const runtime = emailRuntime();
  if (runtime.mode === "preview") {
    const directory = path.resolve(process.cwd(), ".dev-emails");
    await mkdir(directory, { recursive: true });
    const stamp = new Date().toISOString().replaceAll(":", "-");
    const base = `${stamp}-${message.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}`;
    await writeFile(
      path.join(directory, `${base}.json`),
      JSON.stringify(
        {
          to: message.to,
          subject: message.subject,
          text: message.text,
          idempotencyKey: message.idempotencyKey,
          previewOnly: true,
        },
        null,
        2,
      ),
      "utf8",
    );
    await writeFile(path.join(directory, `${base}.html`), message.html, "utf8");
    return { outcome: "previewed", providerMessageId: null, errorSummary: null };
  }

  if (process.env.NODE_ENV !== "production" && !runtime.allowlist.includes(message.to.toLowerCase())) {
    return {
      outcome: "blocked",
      providerMessageId: null,
      errorSummary: "Development environment only sends to EMAIL_TEST_ALLOWLIST",
    };
  }

  if (!runtime.apiKey) {
    return { outcome: "blocked", providerMessageId: null, errorSummary: "EMAIL_API_KEY is not set" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(runtime.apiUrl, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${runtime.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({
        from: runtime.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        reply_to: runtime.replyTo ?? undefined,
      }),
    });
    const raw = await response.text();
    let providerMessageId: string | null = null;
    try {
      const parsed = JSON.parse(raw) as { id?: unknown };
      if (typeof parsed.id === "string" && parsed.id) providerMessageId = parsed.id;
    } catch {
      providerMessageId = null;
    }
    const outcome = classifyProviderResponse({
      httpStatus: response.status,
      providerMessageId,
    });
    return {
      outcome,
      providerMessageId,
      errorSummary: outcome === "accepted" ? null : truncate(raw || `HTTP ${response.status}`),
    };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return {
      outcome: "uncertain",
      providerMessageId: null,
      errorSummary: timedOut ? "Email provider timed out" : "Email provider connection failed",
    };
  } finally {
    clearTimeout(timer);
  }
}
