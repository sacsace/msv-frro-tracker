import "dotenv/config";
import { sessionSecret } from "../lib/env";
import { ensureRootAdmin } from "../lib/ensure-root";
import { hashPassword } from "../lib/password";
import { getPrisma } from "../lib/prisma";

async function main() {
  if (process.env.RAILWAY_ENVIRONMENT_NAME !== "production" || !process.env.RAILWAY_ENVIRONMENT_ID) {
    throw new Error("This initializer must run in the Railway production environment");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  sessionSecret();
  const publicName = process.env.INITIAL_COMPANY_NAME?.trim() ?? "";
  if (!publicName || publicName.length > 160) {
    throw new Error("Set INITIAL_COMPANY_NAME to the public company name (1–160 characters)");
  }

  const prisma = getPrisma();
  await prisma.$transaction(async (db) => {
    const existing = await db.company.findUnique({ where: { publicName }, select: { isActive: true, deletedAt: true } });
    if (existing && (!existing.isActive || existing.deletedAt)) {
      throw new Error("The initial company name belongs to an inactive or deleted company");
    }
    if (!existing) {
      const password = process.env.INITIAL_COMPANY_PASSWORD ?? "";
      if (password.trim().length < 12 || password.length > 200 || password === process.env.ROOT_INITIAL_PASSWORD) {
        throw new Error("Set INITIAL_COMPANY_PASSWORD to a separate password of 12–200 characters");
      }
      await db.company.createMany({
        data: { publicName, passwordHash: await hashPassword(password), notificationLocale: "ko", notificationsEnabled: false },
        skipDuplicates: true,
      });
    }
    await ensureRootAdmin(db);
  });
  console.log("Production initialization complete: ROOT and initial company are ready.");
}

main()
  .catch((error: unknown) => {
    if (error instanceof Error && !error.name.startsWith("Prisma")) {
      console.error(error.message);
    } else {
      console.error("Production initialization failed. Check the database connection and migrations.");
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.env.DATABASE_URL) await getPrisma().$disconnect().catch(() => undefined);
  });
