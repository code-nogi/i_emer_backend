import test from "node:test";
import assert from "node:assert/strict";
import {
  filterBody,
  checkIsClosed,
  checkReopenable,
  checkDeadline,
  checkVoteSelection,
  setAttachments,
  setOptionsToVote,
  relatedToUserFilter,
  checkCanUpdate,
  checkCanReopen,
  checkCanRead,
} from "../utilities/controllerhelpers.mjs";
import { defineAbilityFor } from "../utilities/abilities.mjs";

const is400 = (e) => e.statusCode === 400;
const is403 = (e) => e.statusCode === 403;

test("filterBody: csak az engedett mezők maradnak", () => {
  const out = filterBody({ title: "t", _id: "x", isClosed: true }, ["title"]);
  assert.deepEqual(out, { title: "t" });
});

test("checkIsClosed: zártnál 400, nyitottnál nem dob", () => {
  assert.throws(() => checkIsClosed(true), is400);
  assert.doesNotThrow(() => checkIsClosed(false));
});

test("checkReopenable: nyitottnál 400, zártnál nem dob", () => {
  assert.throws(() => checkReopenable(false), is400);
  assert.doesNotThrow(() => checkReopenable(true));
});

test("checkDeadline: lejárt határidő 400", () => {
  assert.throws(() => checkDeadline(new Date(Date.now() - 1000)), is400);
  assert.doesNotThrow(() => checkDeadline(new Date(Date.now() + 100000)));
});

test("checkVoteSelection: nem létező opció 400", () => {
  const vote = { optionsAndVotes: [{ option: "A" }] };
  assert.doesNotThrow(() => checkVoteSelection(vote, "A"));
  assert.throws(() => checkVoteSelection(vote, "Z"), is400);
});

test("relatedToUserFilter: $or szerző/felelős/audience (+cooperatives)", () => {
  const f = relatedToUserFilter("u1");
  assert.deepEqual(f.$or, [
    { author: "u1" },
    { responsible: "u1" },
    { "audience.id": "u1" },
  ]);
  const f2 = relatedToUserFilter("u1", { includeCooperatives: true });
  assert.ok(f2.$or.some((c) => "cooperatives" in c));
});

test("setAttachments: eltávolításkor visszaadja a törlendőket és üríti a mezőt", () => {
  const request = { body: { attachmentsRemoved: "true" } };
  const document = { attachments: ["/uploads/a.pdf", "/uploads/b.pdf"] };
  const toDelete = setAttachments(request, document);
  assert.deepEqual(toDelete, ["/uploads/a.pdf", "/uploads/b.pdf"]);
  assert.deepEqual(request.body.attachments, []);
  assert.ok(!("attachmentsRemoved" in request.body));
});

test("setAttachments: eltávolítás nélkül üres törlendő-lista", () => {
  const request = { body: {} };
  const document = { attachments: ["/uploads/a.pdf"] };
  assert.deepEqual(setAttachments(request, document), []);
});

test("setOptionsToVote: kliens-szavazatok eldobva, meglévők megtartva", async () => {
  const body = {
    optionsAndVotes: JSON.stringify([
      { option: "A", votes: [{ id: "hacker" }] },
      { option: "B" },
    ]),
  };
  await setOptionsToVote(body, [{ option: "A", votes: [{ id: "u1" }] }]);
  assert.deepEqual(body.optionsAndVotes, [
    { option: "A", votes: [{ id: "u1" }] }, // meglévő megmarad, kliens 'hacker' eldobva
    { option: "B", votes: [] }, // új opció üres votes-szal
  ]);
});

test("setOptionsToVote: hibás JSON -> 400", async () => {
  await assert.rejects(() => setOptionsToVote({ optionsAndVotes: "{nem-json" }), is400);
});

test("setOptionsToVote: nem-tömb JSON -> 400", async () => {
  await assert.rejects(() => setOptionsToVote({ optionsAndVotes: "{}" }), is400);
});

test("checkCanUpdate / checkCanReopen / checkCanRead a CASL ability-vel", () => {
  const com = defineAbilityFor({ id: "u1", role: "COM" });
  const reg = defineAbilityFor({ id: "u2", role: "REG" });
  const makeDoc = (o) => ({ toObject: () => o });

  // update: szerző igen, idegen 403
  assert.doesNotThrow(() => checkCanUpdate(reg, makeDoc({ author: "u2" })));
  assert.throws(() => checkCanUpdate(reg, makeDoc({ author: "x" })), is403);

  // reopen: COM zártat igen; REG 403; COM nyitottat 403
  assert.doesNotThrow(() => checkCanReopen(com, makeDoc({ isClosed: true })));
  assert.throws(() => checkCanReopen(reg, makeDoc({ isClosed: true })), is403);
  assert.throws(() => checkCanReopen(com, makeDoc({ isClosed: false })), is403);

  // read: audience-tag igen, kívülálló 403
  assert.doesNotThrow(() => checkCanRead(reg, makeDoc({ audience: [{ id: "u2" }] })));
  assert.throws(
    () => checkCanRead(reg, makeDoc({ audience: [{ id: "x" }], author: "y", responsible: "z" })),
    is403,
  );
});
