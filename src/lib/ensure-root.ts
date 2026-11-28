import { hashPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";

const ROOT_LOGIN_ID = "root";
const ROOT_PASSWORD = "admin123";
const ROOT_NAME = "Root";

/** Ensures the bootstrap root account exists with the configured defaults. */
export async function ensureRootAdmin(): Promise<void> {
  const prisma = getPrisma();
  const passwordHash = await hashPassword(ROOT_PASSWORD);
  const existing = await prisma.adminUser.findUnique({ where: { loginId: ROOT_LOGIN_ID } });
  if (existing) {
    await prisma.adminUser.update({
      where: { id: existing.id },
      data: {
        name: ROOT_NAME,
        role: "ROOT",
        isActive: true,
        passwordHash,
        email: existing.email ?? "root@msv.local",
      },
    });
    return;
  }
  await prisma.adminUser.create({
    data: {
      loginId: ROOT_LOGIN_ID,
      email: "root@msv.local",
      name: ROOT_NAME,
      role: "ROOT",
      isActive: true,
      passwordHash,
    },
  });
}
