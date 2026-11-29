import { cookies, headers } from "next/headers";
import "server-only";
import { redirect } from "next/navigation";
import { cookieSecure, sessionSecret } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { requestNowMs } from "@/lib/request-time";
import { hashSessionToken, randomToken, secretsEqual } from "@/lib/tokens";

export const CUSTOMER_COOKIE = "msv_customer";
export const ADMIN_COOKIE = "msv_admin";
const CUSTOMER_TTL_SECONDS = 60 * 60 * 12;
const ADMIN_TTL_SECONDS = 60 * 60 * 8;

export type CustomerSession = {
  id: string;
  kind: "CUSTOMER";
  companyId: string;
  companyName: string;
  csrfToken: string;
  expiresAt: Date;
};

export type AdminSession = {
  id: string;
  kind: "ADMIN";
  adminUserId: string;
  adminName: string;
  adminEmail: string | null;
  loginId: string;
  role: "ROOT" | "ADMIN";
  csrfToken: string;
  expiresAt: Date;
};

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function createCustomerSession(companyId: string, verifiedPasswordHash: string): Promise<void> {
  const token = randomToken();
  const csrfToken = randomToken();
  const [headerStore, nowMs] = await Promise.all([headers(), requestNowMs()]);
  await getPrisma().$transaction(async (db) => {
    // Serialize session creation with company password updates.
    const [company] = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Company" WHERE id = ${companyId} AND "passwordHash" = ${verifiedPasswordHash} AND "isActive" FOR UPDATE`;
    if (!company) throw new Error("Company credentials changed during sign-in");
    await db.session.create({
      data: {
        tokenHash: hashSessionToken(sessionSecret(), token),
        csrfToken,
        kind: "CUSTOMER",
        companyId,
        expiresAt: new Date(nowMs + CUSTOMER_TTL_SECONDS * 1000),
        userAgent: headerStore.get("user-agent")?.slice(0, 300) ?? null,
        ipAddress: headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      },
    });
  });
  const jar = await cookies();
  jar.set(CUSTOMER_COOKIE, token, cookieOptions(CUSTOMER_TTL_SECONDS));
}

export async function createAdminSession(adminUserId: string): Promise<void> {
  const token = randomToken();
  const csrfToken = randomToken();
  const [headerStore, nowMs] = await Promise.all([headers(), requestNowMs()]);
  await getPrisma().session.create({
    data: {
      tokenHash: hashSessionToken(sessionSecret(), token),
      csrfToken,
      kind: "ADMIN",
      adminUserId,
      expiresAt: new Date(nowMs + ADMIN_TTL_SECONDS * 1000),
      userAgent: headerStore.get("user-agent")?.slice(0, 300) ?? null,
      ipAddress: headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    },
  });
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, token, cookieOptions(ADMIN_TTL_SECONDS));
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  let tokenHash: string;
  try {
    tokenHash = hashSessionToken(sessionSecret(), token);
  } catch {
    return null;
  }
  const session = await getPrisma().session.findUnique({
    where: { tokenHash },
    include: { company: { select: { id: true, publicName: true, isActive: true } } },
  });
  if (!session || session.kind !== "CUSTOMER" || !session.company || !session.company.isActive) return null;
  const nowMs = await requestNowMs();
  if (session.expiresAt.getTime() <= nowMs) {
    await getPrisma().session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return {
    id: session.id,
    kind: "CUSTOMER",
    companyId: session.company.id,
    companyName: session.company.publicName,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  };
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  let tokenHash: string;
  try {
    tokenHash = hashSessionToken(sessionSecret(), token);
  } catch {
    return null;
  }
  const session = await getPrisma().session.findUnique({
    where: { tokenHash },
    include: { admin: { select: { id: true, name: true, email: true, loginId: true, role: true, isActive: true } } },
  });
  if (!session || session.kind !== "ADMIN" || !session.admin || !session.admin.isActive) return null;
  const nowMs = await requestNowMs();
  if (session.expiresAt.getTime() <= nowMs) {
    await getPrisma().session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return {
    id: session.id,
    kind: "ADMIN",
    adminUserId: session.admin.id,
    adminName: session.admin.name,
    adminEmail: session.admin.email,
    loginId: session.admin.loginId,
    role: session.admin.role,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  };
}

export async function requireCustomer(): Promise<CustomerSession> {
  const session = await getCustomerSession();
  if (!session) redirect("/");
  return session;
}

export async function requireAdmin(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

export async function requireRoot(): Promise<AdminSession> {
  const session = await requireAdmin();
  if (session.role !== "ROOT") redirect("/admin");
  return session;
}

export function csrfMatches(sessionToken: string, formValue: FormDataEntryValue | null): boolean {
  return typeof formValue === "string" && formValue.length > 0 && secretsEqual(sessionToken, formValue);
}

export async function destroyCustomerSession(): Promise<void> {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (token) {
    try {
      await getPrisma().session.deleteMany({
        where: { tokenHash: hashSessionToken(sessionSecret(), token), kind: "CUSTOMER" },
      });
    } catch {
      // The cookie is cleared even when the database row is already gone.
    }
  }
  (await cookies()).delete(CUSTOMER_COOKIE);
}

export async function destroyAdminSession(): Promise<void> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (token) {
    try {
      await getPrisma().session.deleteMany({
        where: { tokenHash: hashSessionToken(sessionSecret(), token), kind: "ADMIN" },
      });
    } catch {
      // The cookie is cleared even when the database row is already gone.
    }
  }
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function revokeCompanySessions(companyId: string): Promise<void> {
  await getPrisma().session.deleteMany({ where: { companyId, kind: "CUSTOMER" } });
}
