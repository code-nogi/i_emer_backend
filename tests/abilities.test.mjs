import test from "node:test";
import assert from "node:assert/strict";
import { defineAbilityFor, subject } from "../utilities/abilities.mjs";

const doc = (o) => subject("Document", o);
const comment = (o) => subject("Comment", o);

test("COM: felsővezetői jogok", () => {
  const a = defineAbilityFor({ id: "u1", role: "COM" });
  assert.equal(a.can("assign", "Responsible"), true);
  assert.equal(a.can("export", "Presentation"), true);
  assert.equal(a.can("create", "User"), true);
  assert.equal(a.can("create", "general"), true); // téma, authors: COM/DCOM
  assert.equal(a.can("reopen", doc({ isClosed: true })), true);
  assert.equal(a.can("reopen", doc({ isClosed: false })), false); // csak lezártat
});

test("REG: nincs vezetői jog", () => {
  const a = defineAbilityFor({ id: "u2", role: "REG" });
  assert.equal(a.can("assign", "Responsible"), false);
  assert.equal(a.can("export", "Presentation"), false);
  assert.equal(a.can("create", "User"), false);
  assert.equal(a.can("create", "general"), false);
  assert.equal(a.can("reopen", doc({ isClosed: true })), false);
});

test("PERS: felhasználó-szerkesztő, de nem commander", () => {
  const a = defineAbilityFor({ id: "u3", role: "PERS" });
  assert.equal(a.can("create", "User"), true);
  assert.equal(a.can("update", "User"), true);
  assert.equal(a.can("assign", "Responsible"), false);
});

test("Document update: szerző/felelős igen, idegen nem", () => {
  const a = defineAbilityFor({ id: "u1", role: "REG" });
  assert.equal(a.can("update", doc({ author: "u1" })), true);
  assert.equal(a.can("update", doc({ responsible: "u1" })), true);
  assert.equal(a.can("update", doc({ author: "x", responsible: "y" })), false);
});

test("Document read: audience-tag / szerző / felelős", () => {
  const a = defineAbilityFor({ id: "u1", role: "REG" });
  assert.equal(a.can("read", doc({ audience: [{ id: "u1" }] })), true);
  assert.equal(a.can("read", doc({ author: "u1" })), true);
  assert.equal(
    a.can("read", doc({ audience: [{ id: "x" }], author: "y", responsible: "z" })),
    false,
  );
});

test("Comment: bárki létrehozhat, csak sajátot szerkeszt", () => {
  const a = defineAbilityFor({ id: "u1", role: "REG" });
  assert.equal(a.can("create", "Comment"), true);
  assert.equal(a.can("update", comment({ commentAuthor: "u1" })), true);
  assert.equal(a.can("update", comment({ commentAuthor: "x" })), false);
});

test("Bejelentkezés nélkül (null): semmilyen jog", () => {
  const a = defineAbilityFor(null);
  assert.equal(a.can("read", doc({ author: "u1" })), false);
  assert.equal(a.can("create", "Comment"), false);
});
