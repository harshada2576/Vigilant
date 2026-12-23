# Vigilant NC — Implementation Progress

**Date:** 2026-12-21
**Branch:** `feat/realtime-matrix-chat-verified` (uncommitted v0.1.6 upgrade, E2EE verification and production gap closure)
**Previous Bridge:** `@seucra/matrix-sdk-bridge@0.1.5` (WASM SHA-256 `18A23C3F80004DAAE5FA9EEB8C353A651ED1D4AC0B39F70B74DD539B3B58FF15`)
**Installed Bridge:** `@seucra/matrix-sdk-bridge@0.1.6` (WASM SHA-256 `9D4840B1750AA21540FD3FDD49BFA809395F9AAF70F6C0E6118ED4C6C95769B4`, size `27,135,751` bytes, integrity `sha512-N7prQbZlfDONsYSF9AuN/8/OjenhK2psUJeoHI+yV6PAn/LoTWAsAoRHJNn2CA94SBGJcyQkGuanqXYOuFbx8g==`)
**Upstream Bridge Repo:** `https://github.com/seucra/matrix-sdk-bridge` (ignored locally via `matrix-sdk-bridge/` in `.gitignore`)

---

## v0.1.6 Upgrade & Integration Completed

### New Bridge Exports Confirmed in `0.1.6`
1. `MatrixBridge.init_with_store(homeserver_url, store_name)` — initializes persistent IndexedDB stores (`<name>`, `<name>::matrix-sdk-crypto`, `<name>::matrix-sdk-state`, `<name>::event_cache`, `<name>::media`).
2. `is_initial_sync_complete()` — reports whether initial sync completed.
3. `on_sync_status(callback)` — emits JSON `{ status, initial_sync_complete, error }`.
4. `list_invited_rooms()` — returns JSON array `[{ room_id, name, inviter, is_direct }]`.
5. `user_id()` — returns authenticated `@user:server` identifier (or `undefined` before login).
6. Also confirmed `send_message()` returns raw `$event_id`, `get_room_history()` includes `event_id`, and `get_room_history()` now enforces `"Initial sync has not completed yet"` until initial sync completes.

### Frontend Changes Made for v0.1.6
- **`frontend/package.json` & `frontend/package-lock.json`**: Upgraded `@seucra/matrix-sdk-bridge` from `^0.1.5` to `^0.1.6` (`postinstall` updated `frontend/public/matrix_sdk_bridge_bg.wasm`).
  - *Note:* Root `package.json` still lists legacy `"@seucra/matrix-sdk-bridge": "^0.1.5"` and was left untouched per task scope.
- **`frontend/src/types/matrix.ts`**: Added `"connected"` to `MatrixSyncStatus`.
- **`frontend/src/services/matrixPayload.mjs` & `.d.mts`**:
  - Added `parseInvitedRooms(raw)` for `bridge.list_invited_rooms()`.
  - Added `parseSyncStatus(raw)` for `bridge.on_sync_status()`.
- **`frontend/src/services/matrixService.ts`**:
  - Switched WASM init to `wasm.default({ module_or_path: "/matrix_sdk_bridge_bg.wasm" })` (eliminated deprecation warning).
  - Switched to `MatrixBridge.init_with_store(homeserverUrl, storeName)` using a per-session IndexedDB store name stored in tab-scoped `sessionStorage` (`matrix_store_name`). Avoids multi-tab user collisions and device ID mismatches across fresh logins; preserves exact crypto store on reload; falls back to `MatrixBridge.init()` only for legacy sessions missing `matrix_store_name`.
  - Registered `bridge.on_sync_status(...)` before `start_sync()`, updating `syncStatus` and refreshing rooms/invites when `initial_sync_complete === true`.
  - Preferred `bridge.user_id()` over session JSON parsing.
  - Replaced temporary direct HTTP `/_matrix/client/v3/sync` invitation polling with native `bridge.list_invited_rooms()`.
  - Cleared `matrix_store_name` on logout.
  - **Bug fixed during Chrome regression:** Changed `[...bridgeChannels, ...bridgeDMs]` to `[...bridgeDMs, ...bridgeChannels]` so DM rooms returned by both lists are always classified as `type: "dm"` instead of `"channel"`.
- **`frontend/src/components/dashboard/ChatWindow.tsx`**:
  - **Bug fixed during Chrome regression:** Gated initial `getRoomHistory()` on `Boolean(room) && syncStatus === "connected"` so bridge `0.1.6`'s new `"Initial sync has not completed yet"` guard doesn't cause a permanent error on page reload.
- **`frontend/src/app/dashboard/layout.tsx` & `frontend/src/app/dashboard/page.tsx`**:
  - Updated status badge to show real `syncStatus` (`SYNCED`, `SYNCING`, `SYNC ERROR`, `OFFLINE`) with `whitespace-nowrap`.
- **`frontend/tests/matrixPayload.test.mjs`**:
  - Added unit tests for `parseInvitedRooms` and `parseSyncStatus`.
- **`frontend/tests/matrixSessionPayload.test.mjs`** (gap closure):
  - Vault record validation and most-recent-session selection (**24/24 total tests passing**).

---

## Production Gap Closure (2026-12-21 continuation)

### 1. Encrypted room creation — UNSUPPORTED, upstream request prepared

Confirmed from the authoritative installed declaration file and upstream `v0.1.6` source:

- `create_room(name: string): Promise<string>` accepts no encryption option. Upstream
  `src/rooms.rs` sets only `request.name`; it does not add an `m.room.encryption` initial
  state event.
- `JsRoom` contains only `room_id` and `name`. No room-list method reports encryption
  state, and there is no `is_room_encrypted()` getter.
- The `m.room.encryption` string inside the WASM binary belongs to the vendored Matrix SDK,
  not to a reachable JavaScript API.

Per policy, no frontend toggle or badge was faked. The explicit upstream API request,
rationale and acceptance criteria are recorded in `docs/UPSTREAM_BRIDGE_REQUEST.md`.

### 2. Secure persistent session restoration — IMPLEMENTED

- **Root cause of the gap:** `sessionStorage` is tab-scoped and cleared on browser close.
  The crypto store survived restarts, but the session (and therefore the same device ID)
  did not, forcing a new login with a new device after every browser restart.
- **New module `frontend/src/services/matrixSessionStore.ts`:** an IndexedDB vault
  (`vigilant-matrix-session` / `sessions`) storing the verbatim `export_session()` payload
  plus the exact `storeName` used with `init_with_store()`, keyed by Matrix user ID.
  Nothing is written to `localStorage`; no token or private key is derived by the frontend.
- **`matrixService.ts`:**
  - On sign-in/register, both the tab cache (`sessionStorage`, retained for the existing
    fast reload path and the temporary directory/presence HTTP calls) and the persistent
    vault are written. A vault write failure aborts sign-in with a clear error.
  - On dashboard mount with an empty tab cache (i.e. after a full browser restart), the
    session is loaded from the vault by saved key, or by most-recent timestamp, then the
    tab cache is rehydrated before the unchanged `restore_session()` flow runs. The same
    device ID and crypto store are therefore reused.
  - On explicit logout: remote `bridge.logout()`, the tab cache, the vault record, and the
    bridge's documented IndexedDB databases (`<name>`, `<name>::matrix-sdk-crypto`,
    `<name>::matrix-sdk-state`, `<name>::event_cache`, `<name>::media`) are cleared. The
    bridge exposes no store-deletion API, so the local databases are removed at the browser
    storage layer on a best-effort basis; remote logout remains authoritative.
- The store name still includes a per-login timestamp, so a *fresh* login intentionally
  creates a new device and crypto store; only session restoration reuses the old one.

### 3. Dependency consistency — FIXED

- Root `package.json` and `package-lock.json` upgraded from `^0.1.5` to `^0.1.6` using the
  same resolved URL and integrity hash as the frontend lockfile. The root had no source
  code using the package, so upgrading (rather than deleting) keeps the workspace intact
  while removing the stale duplicate version.

### 4. Feature verification status

| Feature | Implementation | Static verification | Live verification |
|---|---|---|---|
| Leave Room | `bridge.leave_room()` + `store.leaveRoom()` + UI button in Members modal | Code reviewed; unchanged | Earlier 20-check script did not click the button — still open |
| Directory search | Isolated authenticated HTTP + `normalizeDirectoryResponse` safety checks | Unit test: real IDs / safe HTTP avatars only | Earlier two-profile run; no new code path |
| Presence | Isolated HTTP GET/PUT + `normalizePresenceResponse` / `displayStatusForPresence` | Unit tests: unknown vs offline vs busy | Earlier two-profile run; no new code path |
| Invitations | Native `bridge.list_invited_rooms()` + `parseInvitedRooms` | Unit test for 0.1.6 payload | 20/20 run: live pending invite without refresh, join/decline |
| DM classification | `[...bridgeDMs, ...bridgeChannels]` ordering + `directUserId` | Code reviewed | 20/20 run: DM under `DIRECT MESSAGES` |
| Session restoration | Tab cache + new IndexedDB vault + `restore_session()` | Vault helper unit tests; tsc/lint/build pass | Earlier E2EE run; **new vault path untested live** (no Docker) |
| History / pagination | `get_room_history` / `load_more_history` gated on `syncStatus === "connected"` | Unit tests for history payloads | 20/20 run: reload restores history |
| Deduplication | `stableMessageId` + `mergeUniqueMessages` | Unit tests: stable IDs, no duplicate insertion | 20/20 run: zero duplicates before/after reload |

See `docs/TESTING_GUIDE.md` section 5 for exact commands. Static checks rerun after the
gap-closure changes: `npm test` **24/24**, `tsc --noEmit` **0 errors**, `npm run lint`
**0 errors/warnings**, `npm run build` **PASS** (9 routes), `git diff --check` **clean**.
Live two-profile Synapse checks from the earlier session remain valid for unchanged paths;
the new browser-restart session path has not been rerun against a live homeserver because
the Docker daemon is unavailable in this environment (see "Untested" below).

---

## Verification Results

### 1. E2EE Persistence Verification (`test_e2ee_016.mjs` — Bridge `0.1.6` + Local Synapse + Persistent Chrome Profiles)
- **Result: 12/14 PASS, 2 transient timing checks (later confirmed decrypted!)**
  - `[PASS]` Login & IndexedDB crypto store initialized (`matrix-sdk-crypto` v107 created for both A & B).
  - `[PASS]` Encrypted room verified on Synapse state (`m.megolm.v1.aes-sha2`).
  - `[PASS]` `list_invited_rooms()` returned encrypted invite.
  - `[PASS]` Both accounts uploaded device keys to Synapse (`A=["KBIGIJQQQF"]`, `B=["ZAXXMMQMXW"]`).
  - `[PASS]` Server stores A→B event as `m.room.encrypted` ciphertext (plaintext absent on server).
  - `[FAIL - timing]` Immediate 2.5s check for B decrypting first message (`messages: []` before Megolm `m.room_key` finished syncing; **confirmed decrypted in reload check #9**).
  - `[FAIL - timing]` Immediate 2.5s check for A decrypting B's reply (`serverType=m.room.encrypted`; **confirmed decrypted in reload check #9**).
  - `[PASS]` **Reload preserved exact `device_id`s** (`KBIGIJQQQF` and `ZAXXMMQMXW`).
  - `[PASS]` **Both A and B decrypted OLD encrypted messages after reload** (`A=2 msgs, B=2 msgs`).
  - `[PASS]` **NEW encrypted message A→B after reload decrypted**.
  - `[PASS]` **Full browser close & reopen preserved exact `device_id`s**.
  - `[PASS]` **Both A and B decrypted ALL 3 old encrypted messages after browser restart**.
  - `[PASS]` **NEW encrypted message B→A after browser restart decrypted**.
  - `[PASS]` **ZERO `/keys/upload` HTTP 400 duplicate one-time key errors** across init, reload, and full browser restart.
- **Root cause hypothesis confirmed & resolved:** The duplicate OTK `400` loop seen on `0.1.5` is **gone** in `0.1.6`. `POST /_matrix/client/v3/keys/upload` returned `200 OK` (`{"one_time_key_counts":{"signed_curve25519":50}}`) in both the standalone E2EE harness and the full Next.js app.

### 2. Static & Build Checks (`frontend/`)
- `npm test` → **24/24 passed** after adding the persistent-session vault helper tests (was 22/22 before the gap-closure work).
- `node ./node_modules/typescript/bin/tsc --noEmit` → **0 errors**.
- `npm run lint` → **0 errors, 0 warnings** (after fixing `react-hooks/set-state-in-effect` in `ChatWindow.tsx`).
- `npm run build` (Next.js 16.2.11 Turbopack) → **PASS** (all 9 routes compiled).
- Security scan of `frontend/src` → **0 `localStorage`**, **0 `console.log`**, **0 leaked tokens**.
- `git diff --check` → **0 errors**.

### 3. Full Two-Profile Chrome Regression (`verify_two_profiles.mjs` — Next.js `0.1.6` Prod Build + Synapse)
- **Result: 20/20 PASS, 0 FAIL, 0 NOT VERIFIED**
  - Registration/auth, real user IDs/domains displayed, room create, invite, live pending invite via native `bridge.list_invited_rooms()` (no refresh), join, matching room ID, live A→B & B→A messages, real `$...` `event_id` & read receipts (`200 OK`), zero duplicates before/after reload, bidirectional typing indicators (`net=8`), PNG image display (`naturalWidth > 0`), PDF download (`%PDF-1.4`), TXT `"Text File"` label & exact download, reload session/history restore (fixed via `syncStatus === "connected"` gate), DM create/invite/join (correctly classified under `DIRECT MESSAGES`), and **0 `/keys/upload` 4xx errors**.

---

## Remaining Limitations / Untested

1. **Encrypted-room creation UI — BLOCKED UPSTREAM.** Bridge `0.1.6` has no encryption
   parameter or room encryption state API. No UI toggle was added; see
   `docs/UPSTREAM_BRIDGE_REQUEST.md`. E2EE persistence was verified directly via bridge
   `0.1.6` in persistent Chrome profiles, not via a UI create button.
2. **Remaining temporary direct HTTP exceptions** (isolated in `matrixService.ts`):
   - `POST /_matrix/client/v3/user_directory/search`
   - `GET/PUT /_matrix/client/v3/presence/{userId}/status`

   Bridge `0.1.6` still has no corresponding exports; no upstream request was filed for
   these because they already work and are clearly marked.
3. **Live browser-restart session test for the new IndexedDB vault — UNTESTED.** The
   previous browser-restart E2EE result covered the crypto store with a session restored
   from `sessionStorage`. The newly added vault fallback path compiles and passes all
   static checks but was not rerun against a live homeserver: `docker ps` fails because the
   Docker daemon is not running in this environment. Run the procedure in
   `docs/TESTING_GUIDE.md` section 5.2 before production deployment.
4. **Live two-profile regression after the session changes — NOT RERUN.** The 20/20 result
   above predates the vault change. Re-run the full checklist when Synapse is available.
5. **Production deployment (`https://matrix.seucra.tech`):** Not yet performed; requires
   fresh Synapse secrets, restricted registration, TLS reverse proxy, and production smoke test.
6. **Leave-room UI & `m.image` MIME:** Leave-room button exists in `ChatWindow.tsx` Members
   modal (not exercised in the automated 20-check script). Outbound `m.image` still benefits
   from `detectSafeImageMime(bytes)` safeguard.
