/**
 * Pure validation/selection helpers for the persistent Matrix session vault.
 * Kept framework-free so they can be exercised with `node --test` like
 * matrixPayload.mjs. No credentials are created or transformed here.
 */

/** A vault record is usable only if it can restore a real bridge session. */
export function isValidPersistedSession(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;
  return (
    typeof record.key === "string" && record.key.length > 0 &&
    typeof record.session === "string" && record.session.length > 0 &&
    typeof record.storeName === "string" &&
    typeof record.userId === "string" && /^@[^:\s]+:.+$/.test(record.userId) &&
    Number.isFinite(record.updatedAt)
  );
}

/** Returns the newest valid record, or undefined when the vault is empty/corrupt. */
export function selectMostRecentSession(records) {
  if (!Array.isArray(records)) return undefined;
  const valid = records.filter(isValidPersistedSession);
  valid.sort((a, b) => b.updatedAt - a.updatedAt);
  return valid[0];
}
