import type { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";

const ROOT_LOGIN_ID = "root";
const ROOT_EMAIL = "lee@msventures.in";
const LOCAL_ROOT_PASSWORD = "admin123";

export async function ensureRootAdmin(prisma: Pick<Prisma.TransactionClient, "adminUser"> = getPrisma()): Promise<void> {
  const where = { loginId: ROOT_LOGIN_ID };
  const select = { role: true, isActive: true } as const;
  const existing = await prisma.adminUser.findUnique({ where, select });
  if (existing) {
    if (existing.role !== "ROOT" || !existing.isActive) throw new Error("The root login ID belongs to an inactive or non-root account");
    return;
  }

  const deployed = process.env.NODE_ENV === "production" || Boolean(process.env.RAILWAY_ENVIRONMENT_ID);
  const password = process.env.ROOT_INITIAL_PASSWORD || (deployed ? "" : LOCAL_ROOT_PASSWORD);
  if (deployed && (password.trim().length < 7 || password.length > 200 || password === LOCAL_ROOT_PASSWORD)) {
    throw new Error("Set ROOT_INITIAL_PASSWORD to a non-default password of 7 to 200 characters before initializing root");
  }

  const account = await prisma.adminUser.upsert({
    where,
    update: {},
    create: {
      loginId: ROOT_LOGIN_ID,
      email: ROOT_EMAIL,
      name: "Root",
      role: "ROOT",
      isActive: true,
      passwordHash: await hashPassword(password),
    },
    select,
  });
  if (account.role !== "ROOT" || !account.isActive) {
    throw new Error("The root login ID belongs to an inactive or non-root account");
  }
}
