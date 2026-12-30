
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";

const imageFormats = {
  "image/jpeg": { extension: "jpg" },
  "image/png": { extension: "png" },
  "image/webp": { extension: "webp" },
} as const;

export type SupportedImageMime = keyof typeof imageFormats;
export type StorageProvider = "local" | "cloudinary";

export const maxImageBytes = 5 * 1024 * 1024;

export type StoredImage = {
  id: string;
  objectKey: string;
  fileName: string;
  mimeType: SupportedImageMime;
  sizeBytes: number;
  storageProvider: StorageProvider;
  publicUrl: string;
};

const objectKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

function isSupportedMime(value: string): value is SupportedImageMime {
  return value in imageFormats;
}

export function validateImageBuffer(
  body: Buffer,
  mimeType: string,
): { buffer: Buffer; mimeType: SupportedImageMime } | null {
  if (!Buffer.isBuffer(body) || !isSupportedMime(mimeType)) {
    return null;
  }

  if (body.length === 0 || body.length > maxImageBytes) {
    return null;
  }

  const signatures: Record<SupportedImageMime, number[]> = {
    "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
    "image/jpeg": [255, 216, 255],
    "image/webp": [82, 73, 70, 70],
  };

  const signature = signatures[mimeType];

  if (!signature.every((byte, index) => body[index] === byte)) {
    return null;
  }

  if (
    mimeType === "image/webp" &&
    body.toString("ascii", 8, 12) !== "WEBP"
  ) {
    return null;
  }

  return { buffer: body, mimeType };
}

export function getStorageProvider(
  value = process.env["MEDIA_STORAGE_PROVIDER"],
): StorageProvider {
  const provider = value?.trim().toLowerCase() || "local";

  if (provider !== "local" && provider !== "cloudinary") {
    throw new Error("MEDIA_STORAGE_PROVIDER must be local or cloudinary.");
  }

  return provider;
}

export function resolveStorageDirectory(
  configuredDirectory: string | undefined,
  workingDirectory: string,
  nodeEnv = process.env.NODE_ENV,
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

function configureCloudinary(): void {
  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"]?.trim();
  const apiKey = process.env["CLOUDINARY_API_KEY"]?.trim();
  const apiSecret = process.env["CLOUDINARY_API_SECRET"]?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary storage requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.",
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

async function uploadToCloudinary(
  buffer: Buffer,
  id: string,
  extension: string,
): Promise<{ objectKey: string; publicUrl: string }> {
  configureCloudinary();

  const publicId = `portfolio/${id}`;

  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: "image",
        format: extension,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result?.secure_url || !result.public_id) {
          reject(new Error("Cloudinary did not return a valid image URL."));
          return;
        }

        resolve({
          objectKey: result.public_id,
          publicUrl: result.secure_url,
        });
      },
    );

    upload.end(buffer);
  });
}

export async function storeImage(
  buffer: Buffer,
  mimeType: SupportedImageMime,
): Promise<StoredImage> {
  if (!isSupportedMime(mimeType)) {
    throw new Error("Unsupported image MIME type.");
  }

  if (buffer.length === 0 || buffer.length > maxImageBytes) {
    throw new Error("Image size is invalid.");
  }

  const id = randomUUID();
  const extension = imageFormats[mimeType].extension;
  const fileName = `${id}.${extension}`;
  const provider = getStorageProvider();

  if (provider === "cloudinary") {
    const uploaded = await uploadToCloudinary(buffer, id, extension);

    return {
      id,
      objectKey: uploaded.objectKey,
      fileName,
      mimeType,
      sizeBytes: buffer.length,
      storageProvider: "cloudinary",
      publicUrl: uploaded.publicUrl,
    };
  }

  const objectKey = fileName;
  const directory = getStorageDirectory();
  const targetPath = resolveObjectPath(objectKey, directory);

  await mkdir(directory, { recursive: true });
  await writeFile(targetPath, buffer, { flag: "wx" });

  return {
    id,
    objectKey,
    fileName,
    mimeType,
    sizeBytes: buffer.length,
    storageProvider: "local",
    publicUrl: `/api/media/${id}`,
  };
}

export async function readStoredImage(
  objectKey: string,
): Promise<Buffer> {
  return readFile(resolveObjectPath(objectKey));
}

export async function removeStoredImage(
  objectKey: string,
  provider: StorageProvider = "local",
): Promise<void> {
  if (provider === "cloudinary") {
    configureCloudinary();

    const result = await cloudinary.uploader.destroy(objectKey, {
      resource_type: "image",
      invalidate: true,
    });

    if (result.result !== "ok" && result.result !== "not found") {
      throw new Error("Cloudinary image cleanup failed.");
    }

    return;
  }

  return unlink(resolveObjectPath(objectKey));
}
