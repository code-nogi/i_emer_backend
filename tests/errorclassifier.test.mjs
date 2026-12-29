import test from "node:test";
import assert from "node:assert/strict";
import {
  isNetworkError,
  isFileHandlingError,
  isFileSystemError,
} from "../utilities/errorclassifier.mjs";

test("isNetworkError: hálózati kódok és Mongo-nevek", () => {
  assert.equal(isNetworkError({ code: "ECONNREFUSED" }), true);
  assert.equal(isNetworkError({ code: "ETIMEDOUT" }), true);
  assert.equal(isNetworkError({ name: "MongoNetworkError" }), true);
  assert.equal(isNetworkError({ name: "MongooseServerSelectionError" }), true);
  assert.equal(isNetworkError({ code: "NOPE" }), false);
});

test("isFileHandlingError", () => {
  assert.equal(isFileHandlingError({ code: "ENOENT" }), true);
  assert.equal(isFileHandlingError({ code: "EACCES" }), true);
  assert.equal(isFileHandlingError({ code: "EIO" }), false);
});

test("isFileSystemError", () => {
  assert.equal(isFileSystemError({ code: "EIO" }), true);
  assert.equal(isFileSystemError({ code: "ENOENT" }), false);
});
