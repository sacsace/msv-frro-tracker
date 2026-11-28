import "dotenv/config";
import { ensureRootAdmin } from "../lib/ensure-root";
import { getPrisma } from "../lib/prisma";

async function main() {
  await ensureRootAdmin();
  console.log("Root account is ready. ID: root");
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
