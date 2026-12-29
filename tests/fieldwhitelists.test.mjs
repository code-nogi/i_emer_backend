import test from "node:test";
import assert from "node:assert/strict";
import {
  INFORMATION_UPDATE_FIELDS,
  RECRUIT_UPDATE_FIELDS,
  VOTE_UPDATE_FIELDS,
  USER_CREATE_FIELDS,
  USER_UPDATE_FIELDS,
} from "../utilities/fieldwhitelists.mjs";

test("isClosed NINCS az update-whitelistekben (close/reopen dedikált végpont)", () => {
  for (const list of [
    INFORMATION_UPDATE_FIELDS,
    RECRUIT_UPDATE_FIELDS,
    VOTE_UPDATE_FIELDS,
  ]) {
    assert.ok(!list.includes("isClosed"));
  }
});

test("User whitelistek: _id és position nem engedett, alap mezők igen", () => {
  for (const list of [USER_CREATE_FIELDS, USER_UPDATE_FIELDS]) {
    assert.ok(!list.includes("_id"));
    assert.ok(!list.includes("position"));
    assert.ok(list.includes("firstname"));
    assert.ok(list.includes("role"));
  }
});
