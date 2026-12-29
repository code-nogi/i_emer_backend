import test from "node:test";
import assert from "node:assert/strict";

// A DEMO-módú konstansokat dinamikus importtal töltjük, hogy a DEMO_MODE env a
// constants.mjs kiértékelése ELŐTT be legyen állítva (a statikus import hoistolódna).
process.env.DEMO_MODE = "true";
const { USER_ROLES, USER_RANKS, USER_GROUPS, INFORMATIONTOPICS } = await import(
  "../utilities/constants.mjs"
);

// A jogosultság (abilities.mjs) ezekre a role-kulcsokra hivatkozik hardkódoltan,
// ezért a demó adatokban is MEG KELL lenniük.
const REQUIRED_ROLE_KEYS = ["COM", "DCOM", "PERS", "TPO", "TRAIN", "LOG", "REG", "IDO", "SA", "IC"];

test("DEMO: a jogosultsághoz szükséges role-kulcsok megvannak", () => {
  for (const key of REQUIRED_ROLE_KEYS) {
    assert.ok(key in USER_ROLES, `hiányzó role-kulcs: ${key}`);
  }
});

test("DEMO: civil megnevezések és szenioritási rangok", () => {
  assert.equal(USER_ROLES.COM, "vezérigazgató");
  assert.ok("clvl" in USER_RANKS);
});

test("DEMO: az ALL csoport megvan (a resolveAudience külön kezeli)", () => {
  assert.ok("ALL" in USER_GROUPS);
});

test("DEMO: minden téma-author és csoport-member valós role-kulcs", () => {
  const roles = new Set(Object.keys(USER_ROLES));
  for (const [key, topic] of Object.entries(INFORMATIONTOPICS)) {
    for (const author of topic.authors) {
      assert.ok(roles.has(author), `téma "${key}": ismeretlen role-kulcs "${author}"`);
    }
  }
  for (const [key, group] of Object.entries(USER_GROUPS)) {
    for (const member of group.members ?? []) {
      assert.ok(roles.has(member), `csoport "${key}": ismeretlen role-kulcs "${member}"`);
    }
  }
});
