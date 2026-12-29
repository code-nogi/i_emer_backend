import test from "node:test";
import assert from "node:assert/strict";
import AppError from "../utilities/apperror.mjs";

test("AppError: 4xx -> status 'fail', operational", () => {
  const e = new AppError("nem jó", 400);
  assert.equal(e.statusCode, 400);
  assert.equal(e.status, "fail");
  assert.equal(e.isOperational, true);
  assert.equal(e.message, "nem jó");
  assert.ok(e instanceof Error);
});

test("AppError: 5xx -> status 'error'", () => {
  assert.equal(new AppError("hiba", 500).status, "error");
});

test("AppError: statusCode nélkül -> 500 és 'error'", () => {
  const e = new AppError("x");
  assert.equal(e.statusCode, 500);
  assert.equal(e.status, "error");
});

test("AppError: cause átadható", () => {
  const cause = new Error("gyökér");
  assert.equal(new AppError("burkolt", 400, cause).cause, cause);
});
