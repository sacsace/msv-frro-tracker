import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { storageRuntime, type StorageRuntime } from "@/lib/env";

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Object storage is not configured");
    this.name = "StorageNotConfiguredError";
  }
}

function localRoot(): string {
  return path.resolve(process.cwd(), ".data", "uploads");
}

function localPath(key: string): string {
  if (!/^[a-zA-Z0-9/_\-.]+$/.test(key) || key.includes("..")) {
    throw new Error("Invalid storage key");
  }
  const root = localRoot();
  const full = path.resolve(root, ...key.split("/"));
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return full;
}

function s3Client(config: Extract<StorageRuntime, { driver: "s3" }>): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: config.forcePathStyle,
  });
}

export async function putPrivateObject(input: {
  key: string;
  body: Uint8Array;
  contentType: string;
}): Promise<void> {
  const config = storageRuntime();
  if (config.driver === "unconfigured") throw new StorageNotConfiguredError();
  if (config.driver === "local") {
    const full = localPath(input.key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, input.body);
    return;
  }
  const client = s3Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    }),
  );
}

export async function readPrivateObject(key: string): Promise<Uint8Array> {
  const config = storageRuntime();
  if (config.driver === "unconfigured") throw new StorageNotConfiguredError();
  if (config.driver === "local") {
    return readFile(localPath(key));
  }
  const client = s3Client(config);
  const response = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  if (!response.Body) throw new Error("Empty object");
  return response.Body.transformToByteArray();
}

export async function deletePrivateObject(key: string): Promise<void> {
  const config = storageRuntime();
  if (config.driver === "local") {
    const { rm } = await import("node:fs/promises");
    await rm(localPath(key), { force: true });
    return;
  }
  if (config.driver === "unconfigured") return;
  const client = s3Client(config);
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
