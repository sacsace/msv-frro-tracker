import { canCustomerReadVersion } from "@/lib/domain/access";
import { canPreviewMime } from "@/lib/domain/files";
import { readPrivateObject } from "@/lib/storage";
import { getAdminSession, getCustomerSession } from "@/lib/session";
import { getPrisma } from "@/lib/prisma";

export const instant = false;

function disposition(kind: "inline" | "attachment", fileName: string): string {
  const fallback = fileName.replace(/[^\w.\-() ]+/g, "_") || "document";
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(request: Request, context: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await context.params;
  const version = await getPrisma().documentVersion.findUnique({
    where: { id: versionId },
    include: { document: { include: { application: { select: { companyId: true, isVisibleToCustomer: true, isArchived: true, applicant: { select: { deletedAt: true } } } } } } },
  });
  if (!version) return new Response("Not found", { status: 404 });

  const admin = await getAdminSession();
  const customer = admin ? null : await getCustomerSession();
  const allowed = admin
    ? true
    : customer
      ? canCustomerReadVersion({
          sessionCompanyId: customer.companyId,
          companyId: version.document.application.companyId,
          applicationVisible: version.document.application.isVisibleToCustomer,
          applicationArchived: version.document.application.isArchived || version.document.application.applicant.deletedAt !== null,
          versionVisible: version.isCustomerVisible,
        })
      : false;
  if (!allowed) return new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  const wantsInline = url.searchParams.get("disposition") === "inline" && canPreviewMime(version.mimeType);
  try {
    const bytes = await readPrivateObject(version.storageKey);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": version.mimeType,
        "Content-Disposition": disposition(wantsInline ? "inline" : "attachment", version.originalFileName),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
