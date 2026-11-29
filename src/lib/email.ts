import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { configuredEmailRuntime } from "@/lib/mail-settings";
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

export async function sendEmail(message: OutboundEmail, purpose?: "connection-test"): Promise<SendEmailResult> {
  let runtime;
  try {
    runtime = await configuredEmailRuntime();
  } catch {
    return { outcome: "blocked", providerMessageId: null, errorSummary: "Email settings could not be loaded" };
  }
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

  const allowedRecipients = purpose === "connection-test" ? runtime.connectionTestAllowlist : runtime.allowlist;
  if (process.env.NODE_ENV !== "production" && !allowedRecipients.includes(message.to.toLowerCase())) {
    return {
      outcome: "blocked",
      providerMessageId: null,
      errorSummary: "Development environment only sends to EMAIL_TEST_ALLOWLIST",
    };
  }

  const replyTo = runtime.replyTo?.split(",").map((address) => address.trim()).filter(Boolean);
  if (runtime.gmail) {
    const { user, password } = runtime.gmail;
    if (!password) return { outcome: "blocked", providerMessageId: null, errorSummary: "Gmail app password is missing" };
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com", port: 465, secure: true,
      auth: { user, pass: password },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    });
    try {
      const result = await transport.sendMail({
        from: runtime.from, to: message.to, replyTo,
        subject: message.subject, text: message.text, html: message.html,
      });
      if (result.accepted.length) {
        return { outcome: "accepted", providerMessageId: result.messageId, errorSummary: null };
      }
      return { outcome: "failed", providerMessageId: null, errorSummary: "Gmail did not accept the recipient" };
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? error.code : null;
      if (code === "EAUTH" || code === "EENVELOPE") {
        return { outcome: "failed", providerMessageId: null, errorSummary: "Gmail rejected the credentials or mail envelope" };
      }
      return { outcome: "uncertain", providerMessageId: null, errorSummary: "Gmail did not confirm acceptance" };
    } finally {
      transport.close();
    }
  }

  if (!runtime.apiKey) {
    return { outcome: "blocked", providerMessageId: null, errorSummary: "EMAIL_API_KEY is not set" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(runtime.apiUrl, {
      method: "POST",
      redirect: "error",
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
        reply_to: replyTo,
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
