import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const imageFormats = {
  "image/jpeg": { extension: "jpg" },
  "image/png": { extension: "png" },
  "image/webp": { extension: "webp" },
} as const;

export type SupportedImageMime = keyof typeof imageFormats;

export const maxImageBytes = 5 * 1024 * 1024;

export type StoredImage = {
  id: string;
  objectKey: string;
  fileName: string;
  mimeType: SupportedImageMime;
  sizeBytes: number;
};

const objectKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isSupportedMime(value: string): value is SupportedImageMime {
  return value in imageFormats;
}

export function validateImageBuffer(
  body: unknown,
  mimeType: string,
): { buffer: Buffer; mimeType: SupportedImageMime } | null {
  if (!Buffer.isBuffer(body) || body.length === 0 || body.length > maxImageBytes) {
    return null;
  }
  if (!isSupportedMime(mimeType)) {
    return null;
  }

  const isPng =
    mimeType === "image/png" &&
    body.length >= 8 &&
    body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg =
    mimeType === "image/jpeg" &&
    body.length >= 3 &&
    body[0] === 0xff &&
    body[1] === 0xd8 &&
    body[2] === 0xff;
  const isWebp =
    mimeType === "image/webp" &&
    body.length >= 12 &&
    body.toString("ascii", 0, 4) === "RIFF" &&
    body.toString("ascii", 8, 12) === "WEBP";

  if (!isPng && !isJpeg && !isWebp) {
    return null;
  }

  return { buffer: body, mimeType };
}

export function resolveStorageDirectory(
  configuredDirectory: string | undefined,
  workingDirectory: string,
  nodeEnv = process.env["NODE_ENV"],
): string {
  const configuredPath = configuredDirectory?.trim();
  if (
    nodeEnv === "production" &&
    (!configuredPath || !path.isAbsolute(configuredPath))
  ) {
    throw new Error(
      "MEDIA_UPLOAD_DIRECTORY must be an absolute path in production.",
    );
  }

  return path.resolve(workingDirectory, configuredPath || "uploads");
}

function getStorageDirectory(): string {
  return resolveStorageDirectory(
    process.env["MEDIA_UPLOAD_DIRECTORY"],
    process.cwd(),
  );
}

function resolveObjectPath(
  objectKey: string,
  directory = getStorageDirectory(),
): string {
  if (!objectKeyPattern.test(objectKey)) {
    throw new Error("Stored media key is invalid.");
  }

  const targetPath = path.resolve(directory, objectKey);
  if (path.dirname(targetPath) !== directory) {
    throw new Error("Stored media path is outside the configured directory.");
  }
  return targetPath;
}

export async function storeImage(
  buffer: Buffer,
  mimeType: SupportedImageMime,
): Promise<StoredImage> {
  const id = randomUUID();
  const extension = imageFormats[mimeType].extension;
  const objectKey = `${id}.${extension}`;
  const directory = getStorageDirectory();
  const targetPath = resolveObjectPath(objectKey, directory);

  await mkdir(directory, { recursive: true });
  await writeFile(targetPath, buffer, { flag: "wx" });
  return {
    id,
    objectKey,
    fileName: objectKey,
    mimeType,
    sizeBytes: buffer.length,
  };
}

export async function readStoredImage(objectKey: string): Promise<Buffer> {
  return readFile(resolveObjectPath(objectKey));
}

export async function removeStoredImage(objectKey: string): Promise<void> {
  await unlink(resolveObjectPath(objectKey));
}
