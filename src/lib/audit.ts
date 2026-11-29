import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

export async function writeAudit(input: {
  adminUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}, db: Pick<Prisma.TransactionClient, "auditLog"> = getPrisma()): Promise<void> {
  await db.auditLog.create({
    data: {
      adminUserId: input.adminUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: input.metadata,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
