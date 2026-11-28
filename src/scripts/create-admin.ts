import "dotenv/config";
import { hashPassword } from "../lib/password";
import { getPrisma } from "../lib/prisma";
import { ensureRootAdmin } from "../lib/ensure-root";

function required(name: string): string {
  const value = process.env[name]?.trim() ?? "";
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function main() {
  await ensureRootAdmin();
  const loginId = (process.env.ADMIN_LOGIN_ID?.trim() || required("ADMIN_EMAIL").split("@")[0] || "").toLowerCase();
  const name = required("ADMIN_NAME");
  const password = required("ADMIN_PASSWORD");
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
  if (!loginId || loginId === "root") throw new Error("ADMIN_LOGIN_ID must be set and cannot be root");
  if (password.length < 8 || password.length > 200) throw new Error("ADMIN_PASSWORD must be 8 to 200 characters");
  if (email && !email.includes("@")) throw new Error("ADMIN_EMAIL must look like an email when set");

  const passwordHash = await hashPassword(password);
  const prisma = getPrisma();
  const existing = await prisma.adminUser.findFirst({
    where: { OR: [{ loginId }, ...(email ? [{ email }] : [])] },
    select: { id: true, role: true },
  });
  if (existing?.role === "ROOT") throw new Error("Refusing to overwrite the root account");
  if (existing) {
    await prisma.adminUser.update({
      where: { id: existing.id },
      data: { loginId, name, email, passwordHash, isActive: true, role: "ADMIN" },
    });
    await prisma.session.deleteMany({ where: { adminUserId: existing.id } });
    console.log("Updated the administrator and signed out existing admin sessions.");
    return;
  }
  await prisma.adminUser.create({
    data: { loginId, email, name, passwordHash, isActive: true, role: "ADMIN" },
  });
  console.log("Created the administrator.");
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]") : "failed";
    console.error(message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPrisma().$disconnect().catch(() => undefined);
  });
