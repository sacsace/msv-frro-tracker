export const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "doc", "docx", "xls", "xlsx"] as const;

export type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

const MIME_BY_EXTENSION: Record<AllowedExtension, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export type FileInspection =
  | { ok: true; extension: AllowedExtension; mimeType: string; canPreview: boolean }
  | { ok: false; reason: "empty" | "size" | "extension" | "content" };

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function extensionOf(fileName: string): string | null {
  const base = fileName.trim().split(/[/\\]/).pop() ?? "";
  if (!base || base.startsWith(".")) return null;
  const parts = base.toLowerCase().split(".");
  if (parts.length < 2) return null;
  return parts[parts.length - 1] ?? null;
}

function contentMatches(extension: AllowedExtension, bytes: Uint8Array): boolean {
  if (extension === "pdf") return startsWith(bytes, [0x25, 0x50, 0x44, 0x46]);
  if (extension === "jpg" || extension === "jpeg") return startsWith(bytes, [0xff, 0xd8, 0xff]);
  if (extension === "png") {
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (extension === "doc" || extension === "xls") {
    return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  }
  return (
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWith(bytes, [0x50, 0x4b, 0x07, 0x08])
  );
}

export function inspectUpload(input: {
  fileName: string;
  bytes: Uint8Array;
  maxBytes: number;
}): FileInspection {
  if (input.bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (input.bytes.byteLength > input.maxBytes) return { ok: false, reason: "size" };
  const extension = extensionOf(input.fileName);
  if (!extension || !ALLOWED_EXTENSIONS.includes(extension as AllowedExtension)) {
    return { ok: false, reason: "extension" };
  }
  const allowed = extension as AllowedExtension;
  if (!contentMatches(allowed, input.bytes)) return { ok: false, reason: "content" };
  return {
    ok: true,
    extension: allowed,
    mimeType: MIME_BY_EXTENSION[allowed],
    canPreview: allowed === "pdf" || allowed === "jpg" || allowed === "jpeg" || allowed === "png",
  };
}

export function canPreviewMime(mimeType: string): boolean {
  return mimeType === "application/pdf" || mimeType === "image/jpeg" || mimeType === "image/png";
}

export function safeStorageName(fileName: string): string {
  const base = (fileName.split(/[/\\]/).pop() ?? "file").normalize("NFKC");
  const cleaned = base.replace(/[^\p{L}\p{N}._()\- ]+/gu, "_").slice(0, 120);
  return cleaned || "file";
}
