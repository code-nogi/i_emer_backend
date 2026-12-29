import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  toPublicUrl,
  deleteUploadedFiles,
  UPLOADS_DIR,
} from "../utilities/upload.mjs";

test("toPublicUrl: a lemezútból /uploads-relatív URL lesz", () => {
  const file = { path: path.join(UPLOADS_DIR, "comments", "x.pdf") };
  assert.equal(toPublicUrl(file), "/uploads/comments/x.pdf");
});

test("deleteUploadedFiles: UPLOADS_DIR-en belüli fájlt töröl", async () => {
  const dir = path.join(UPLOADS_DIR, "comments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "_tmp_del.txt");
  fs.writeFileSync(file, "x");
  await deleteUploadedFiles(["/uploads/comments/_tmp_del.txt"]);
  assert.equal(fs.existsSync(file), false);
});

test("deleteUploadedFiles: path-traversal NEM töröl az UPLOADS_DIR-en kívül", async () => {
  // A sentinel az UPLOADS_DIR fölött két szinttel (a backend gyökerében).
  const sentinel = path.join(UPLOADS_DIR, "..", "..", "_tmp_sentinel.txt");
  fs.writeFileSync(sentinel, "titok");
  try {
    // Egy DB-be csempészett, ".."-öket tartalmazó URL, ami kilépne a mappából.
    await deleteUploadedFiles(["/uploads/../../_tmp_sentinel.txt"]);
    assert.equal(fs.existsSync(sentinel), true, "a külső fájl nem törölhető");
  } finally {
    fs.rmSync(sentinel, { force: true });
  }
});
