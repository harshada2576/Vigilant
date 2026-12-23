import assert from "node:assert/strict";
import test from "node:test";
import { isValidPersistedSession, selectMostRecentSession } from "../src/services/matrixSessionPayload.mjs";

const validRecord = (overrides = {}) => ({
  key: "@alice:example.org",
  session: '{"meta":{"user_id":"@alice:example.org"},"tokens":{"access_token":"opaque"}}',
  storeName: "vigilant_example_org_alice_m1",
  userId: "@alice:example.org",
  updatedAt: 1_700_000_000_000,
  ...overrides,
});

test("vault records require a real Matrix user ID and a non-empty opaque session", () => {
  assert.equal(isValidPersistedSession(validRecord()), true);
  assert.equal(isValidPersistedSession(null), false);
  assert.equal(isValidPersistedSession([]), false);
  assert.equal(isValidPersistedSession({ ...validRecord(), session: "" }), false);
  assert.equal(isValidPersistedSession({ ...validRecord(), userId: "alice" }), false);
  assert.equal(isValidPersistedSession({ ...validRecord(), updatedAt: "yesterday" }), false);
  // Legacy sessions without a bridge store are still valid (bridge falls back to init()).
  assert.equal(isValidPersistedSession({ ...validRecord(), storeName: "" }), true);
});

test("most-recent vault selection ignores corrupt records and never exposes tokens", () => {
  const older = validRecord({ updatedAt: 1_000 });
  const newer = validRecord({ userId: "@bob:example.org", key: "@bob:example.org", updatedAt: 9_000 });
  const corrupt = { ...validRecord(), session: undefined, updatedAt: 99_999 };

  const selected = selectMostRecentSession([older, corrupt, newer]);
  assert.equal(selected?.userId, "@bob:example.org");
  assert.equal(selected?.storeName, "vigilant_example_org_alice_m1");
  assert.equal(selectMostRecentSession([]), undefined);
  assert.equal(selectMostRecentSession(undefined), undefined);
  assert.equal(selectMostRecentSession([corrupt]), undefined);
});
