/**
 * matrixSessionStore.ts
 *
 * Persistent, origin-scoped vault for the bridge-exported Matrix session.
 *
 * Why IndexedDB and not localStorage:
 * - localStorage is explicitly forbidden for tokens/private keys.
 * - sessionStorage is tab-scoped and is cleared when the browser closes, so it
 *   cannot preserve the same device ID across a full browser restart.
 * - IndexedDB survives browser restarts, is origin-scoped, and is already the
 *   storage layer used by the bridge crypto store.
 *
 * The record contains the session JSON returned by `MatrixBridge.export_session()`.
 * That payload includes the access token and device id; it is the only supported
 * way to restore the exact same Matrix device via `restore_session()`. Nothing
 * here invents or derives credentials.
 */

import { isValidPersistedSession, selectMostRecentSession } from "./matrixSessionPayload.mjs";

const SESSION_DB_NAME = "vigilant-matrix-session";
const SESSION_DB_VERSION = 1;
const SESSION_STORE_NAME = "sessions";

/** Known/observed IndexedDB suffixes for bridge 0.1.6 `init_with_store(name, ...)`. */
const BRIDGE_STORE_SUFFIXES = ["", "::matrix-sdk-crypto", "::matrix-sdk-state", "::event_cache", "::media"];

export interface PersistedMatrixSession {
  /** Stable key for this session (the authenticated Matrix user ID). */
  key: string;
  /** Verbatim output of MatrixBridge.export_session(). Opaque to the frontend. */
  session: string;
  /** Store name passed to MatrixBridge.init_with_store(). */
  storeName: string;
  /** Matrix user ID, kept for validation after a browser restart. */
  userId: string;
  /** Millisecond timestamp used only to pick the most recent session. */
  updatedAt: number;
}

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openSessionDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const request = indexedDB.open(SESSION_DB_NAME, SESSION_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SESSION_STORE_NAME)) {
        database.createObjectStore(SESSION_STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the Matrix session vault."));
    request.onblocked = () => reject(new Error("The Matrix session vault is blocked by another tab. Close other Vigilant tabs and retry."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("The Matrix session vault transaction was aborted."));
    transaction.onerror = () => reject(transaction.error ?? new Error("The Matrix session vault transaction failed."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not read the Matrix session vault."));
  });
}

/** Writes (or replaces) the persistent session record for a Matrix user. */
export async function persistMatrixSession(record: PersistedMatrixSession): Promise<void> {
  const database = await openSessionDb();
  try {
    const transaction = database.transaction(SESSION_STORE_NAME, "readwrite");
    transaction.objectStore(SESSION_STORE_NAME).put(record);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

/** Reads the persistent session record for a specific Matrix user. */
export async function loadMatrixSession(key: string): Promise<PersistedMatrixSession | undefined> {
  const database = await openSessionDb();
  try {
    const transaction = database.transaction(SESSION_STORE_NAME, "readonly");
    const value = await requestResult<unknown>(
      transaction.objectStore(SESSION_STORE_NAME).get(key)
    );
    await transactionDone(transaction);
    return isValidPersistedSession(value) ? value : undefined;
  } finally {
    database.close();
  }
}

/** Returns the most recently written session, used after a full browser restart. */
export async function loadMostRecentMatrixSession(): Promise<PersistedMatrixSession | undefined> {
  const database = await openSessionDb();
  try {
    const transaction = database.transaction(SESSION_STORE_NAME, "readonly");
    const all = await requestResult<unknown[]>(
      transaction.objectStore(SESSION_STORE_NAME).getAll()
    );
    await transactionDone(transaction);
    return selectMostRecentSession(all) as PersistedMatrixSession | undefined;
  } finally {
    database.close();
  }
}

/** Removes one persistent session record. */
export async function deleteMatrixSession(key: string): Promise<void> {
  const database = await openSessionDb();
  try {
    const transaction = database.transaction(SESSION_STORE_NAME, "readwrite");
    transaction.objectStore(SESSION_STORE_NAME).delete(key);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      resolve();
      return;
    }
    let settled = false;
    const finish = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      outcome();
    };
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => finish(resolve);
    request.onerror = () => finish(() => reject(request.error ?? new Error(`Could not delete ${name}.`)));
    request.onblocked = () => finish(() => reject(new Error(`Deleting ${name} is blocked by another open connection.`)));
    // Never block explicit logout on a browser that will not release a store.
    setTimeout(() => finish(() => reject(new Error(`Timed out deleting ${name}.`))), 3000);
  });
}

/**
 * Best-effort removal of the bridge/SDK IndexedDB databases for one store name.
 * The bridge does not expose a store-deletion API, so this attempts the known
 * store-name suffixes at the browser storage layer.
 * It is intentionally non-fatal: remote logout already invalidates the token.
 */
export async function deleteBridgeStores(storeName: string): Promise<void> {
  if (!hasIndexedDb() || !storeName) return;
  const names = BRIDGE_STORE_SUFFIXES.map((suffix) => `${storeName}${suffix}`);
  await Promise.all(
    names.map(async (name) => {
      try {
        await deleteDatabase(name);
      } catch {
        // Other tabs or the still-live WASM bridge may hold a connection.
        // The remote logout is authoritative; leftover local caches are harmless.
      }
    })
  );
}
