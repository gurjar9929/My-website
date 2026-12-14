import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  readStoredImage,
  removeStoredImage,
  resolveStorageDirectory,
  storeImage,
} from "../src/media/storage.ts";

test("resolves relative media paths from the API working directory", () => {
  const workingDirectory = path.join(tmpdir(), "portfolio-api");

  assert.equal(
    resolveStorageDirectory("uploads", workingDirectory, "development"),
    path.resolve(workingDirectory, "uploads"),
  );
  assert.equal(
    resolveStorageDirectory(undefined, workingDirectory, "development"),
    path.resolve(workingDirectory, "uploads"),
  );
});

test("requires an absolute media directory for production storage", () => {
  const workingDirectory = path.join(tmpdir(), "portfolio-api");
  const absoluteDirectory = path.join(tmpdir(), "portfolio-media");

  assert.equal(
    resolveStorageDirectory(absoluteDirectory, workingDirectory, "production"),
    path.resolve(absoluteDirectory),
  );
  assert.throws(
    () => resolveStorageDirectory("uploads", workingDirectory, "production"),
    /absolute path in production/,
  );
  assert.throws(
    () => resolveStorageDirectory(undefined, workingDirectory, "production"),
    /absolute path in production/,
  );
});

test("stores, reads, and removes images only within the configured directory", async () => {
  const storageDirectory = await mkdtemp(
    path.join(tmpdir(), "portfolio-media-test-"),
  );
  const previousDirectory = process.env["MEDIA_UPLOAD_DIRECTORY"];
  const previousNodeEnv = process.env["NODE_ENV"];
  process.env["MEDIA_UPLOAD_DIRECTORY"] = storageDirectory;
  process.env["NODE_ENV"] = "test";

  try {
    const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const stored = await storeImage(image, "image/png");

    assert.deepEqual(await readStoredImage(stored.objectKey), image);
    assert.deepEqual(
      await readFile(path.join(storageDirectory, stored.objectKey)),
      image,
    );
    await removeStoredImage(stored.objectKey);
    await assert.rejects(readStoredImage(stored.objectKey), { code: "ENOENT" });
    await assert.rejects(readStoredImage("../outside.png"), /key is invalid/);
    await assert.rejects(removeStoredImage("../outside.png"), /key is invalid/);
  } finally {
    if (previousDirectory === undefined) {
      delete process.env["MEDIA_UPLOAD_DIRECTORY"];
    } else {
      process.env["MEDIA_UPLOAD_DIRECTORY"] = previousDirectory;
    }
    if (previousNodeEnv === undefined) {
      delete process.env["NODE_ENV"];
    } else {
      process.env["NODE_ENV"] = previousNodeEnv;
    }
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
