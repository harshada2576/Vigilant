# Vigilant NC — Implementation Progress

**Date:** 2026-12-21  
**Branch:** `docs/refresh-and-ignore-rules-2026-11-10`  
**Installed Bridge:** `@seucra/matrix-sdk-bridge@0.1.5` (WASM SHA-256 `18A23C3F80004DAAE5FA9EEB8C353A651ED1D4AC0B39F70B74DD539B3B58FF15`)  
**Upstream Bridge Note:** `matrix-sdk-bridge/src/` and `Cargo.toml` are not in this repository (split out to `https://github.com/seucra/matrix-sdk-bridge` in commit `a4be1aa4`). Version `0.1.6` is not published on npm.

---

## Completed Work

### 1. Audit & Planning
- Verified repository state, git diff (preserved all 5 uncommitted user files), npm registry versions, WASM hashes, tracked secrets (`homeserver.yaml.example` only), and local Docker Synapse (`http://localhost:8008`).
- Created [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [TESTING_GUIDE.md](TESTING_GUIDE.md), and [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

### 2. Types, Payload Validation & Store
- **`frontend/src/types/matrix.ts`**: Added `MatrixInvitedRoom` and optional `eventId?: string` on `MatrixMessage`.
- **`frontend/src/services/matrixPayload.mjs` & `.d.mts`**:
  - Added `isMatrixEventId`, `eventId` extraction in `normalizeMessage`, and preference of real Matrix `event_id` over deterministic fingerprint in `stableMessageId`.
  - Added `parseInvitedRoomsFromSync` and `applyInviteSyncDelta` for real Matrix invite sync (adds new invites, removes joined/left rooms, captures room name, inviter, and `is_direct` flag).
  - Replaced PDF-only validation with `inferSafeFileMime`, expanded `safeMediaMime`, and added `fileTypeLabel` to support images (JPEG, PNG, GIF, WebP, AVIF), PDF, TXT, CSV, MD, JSON, RTF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, GZIP, TAR while blocking active/executable content (`text/html`, `image/svg+xml`, scripts, executables).
  - Updated `mediaBytesMatchMime` to verify magic bytes for ZIP/OOXML (`PK`) and GZIP (`1f 8b`) in addition to images and PDFs.
- **`frontend/src/store/matrixStore.ts`**: Added `invitedRooms`, `setInvitedRooms`, `removeInvitedRoom`, and reset cleanup on logout.

### 3. Matrix Service (`frontend/src/services/matrixService.ts`)
- Preserved all user edits (`scheduleRoomRefresh`, object-or-string `on_message`, auto-refresh for unknown rooms, v12 room IDs).
- Added incremental `fetchInvitedRooms()` using filtered `GET /_matrix/client/v3/sync?timeout=0&set_presence=offline&since=...` (fixed Synapse initial-sync caching discovered during live verification by tracking `inviteSyncSince` and applying `applyInviteSyncDelta`).
- Added `cache: "no-store"` to `fetchMatrix`.
- Added `joinRoom(roomIdOrAlias)`, `acceptInvitation(roomId)`, and `declineInvitation(roomId)` delegating to bridge `join_room()` / `leave_room()`.
- Wired `eventId` through `on_message`, `getRoomHistory`, and `loadMoreHistory`; hardened `on_typing` validation (`isMatrixRoomId`, `isMatrixUserId`); validated `isMatrixEventId` in `markAsRead`.
- Updated `sendMessage` to use `inferSafeFileMime` and allow safe non-PDF attachments up to 25 MB.
- Triggered quiet room list refresh after DM creation and cleared `inviteSyncSince` on logout.

### 4. Dashboard, ChatWindow & ChatBubble UI
- **`frontend/src/app/dashboard/layout.tsx`**:
  - Fixed URL encoding (`encodeURIComponent(room.id)`) on room navigation and `decodeURIComponent` when matching active sidebar route.
  - Added **Pending Invitations** sidebar section showing room name, inviter ID, **Join**, and **Decline** buttons with loading and error states.
  - Added **Join Existing Room by ID / Alias** form inside the Create Channel modal.
- **`frontend/src/components/dashboard/ChatWindow.tsx`**:
  - Wired throttled/debounced `sendTypingNotice(roomId, true/false)` (stops after 4s idle, on send, on room change, and unmount).
  - Rendered real-time typing indicator bar above composer (excluding current user).
  - Wired `markAsRead(roomId, latestEventId)` when a real Matrix `$...` event ID is received, deduplicated via `lastReadEventIdRef`.
  - Replaced PDF-only file picker and `FileReader.readAsDataURL` with safe multi-type attachment picker and revocable `URL.createObjectURL` image previews.
  - Added **Leave Room** action inside the Room Members modal.
  - Updated composer status text after Matrix accepts a send request.
- **`frontend/src/components/ui/chat-bubble.tsx`**:
  - Removed hardcoded `"PDF Document"` and `"document.pdf"` labels; derived labels and download names from actual `mimeType` and `fileName`.
  - Enabled safe non-PDF downloads using `safeMediaMime` / `inferSafeFileMime` and `rel="noopener noreferrer"`.
  - **Fix found during real two-profile Chrome E2E verification:** Bridge `0.1.5` omits `info.mimetype` on uploaded `m.image` events (`mime_type: null`), which previously caused `chat-bubble.tsx` to reject valid downloaded PNGs. Added `detectSafeImageMime(bytes)` (magic-byte allowlist for PNG, JPEG, GIF, WebP, AVIF) in `matrixPayload.mjs` and wired it into `chat-bubble.tsx`.

### 5. Docker Configuration
- **`docker-compose.yml`**: Removed unused `minio` service (default `minioadmin` creds, unpullable `minio/minio:latest` image) and unused `minio_data` volume. Added PostgreSQL healthcheck and `service_healthy` condition for Synapse, plus `${POSTGRES_PASSWORD:-password}` env substitution.

---

## Verification Evidence

### Commands Executed
- `npm test` in `frontend/` → **20/20 passed** (`duration_ms: 510ms`, includes `detectSafeImageMime`).
- `node ./node_modules/typescript/bin/tsc --noEmit` in `frontend/` → **0 errors**.
- `npm run lint` in `frontend/` → **0 errors, 0 warnings**.
- `npm run build` in `frontend/` → **PASS** (Turbopack compiled all 9 routes).
- `docker compose config --services` → `postgres`, `synapse`.
- `git diff --check` → **0 errors**.

### Two-Profile Real Chrome E2E Verification (`http://localhost:3000` + `http://localhost:8008`)
Executed via isolated Playwright-controlled Chrome contexts (`ctxA` and `ctxB`, completely separate cookies, `sessionStorage`, `localStorage`, IndexedDB, and cache) using the real `@seucra/matrix-sdk-bridge@0.1.5` WASM binary and production `next build`:

- **Initial run (`task-219`):** **17 PASS, 2 FAIL** — reproduced a real frontend/bridge defect where `qa_img_mxxb7jia.png` downloaded `200 OK` from Synapse but failed to render because bridge `0.1.5` omitted `info.mimetype`. The second failure was a test timing assertion checking `body` before the sidebar hydrated (screenshot confirmed both user ID and domain were displayed).
- **Post-fix run (`task-274`):** **19 PASS, 0 FAIL, 0 NOT VERIFIED**
  - Both accounts (`@qa_a_mxxbj9km:matrix.seucra.tech`, `@qa_b_mxxbj9km:matrix.seucra.tech`) registered and authenticated via bridge; real user IDs and domain displayed.
  - Channel room created (`!enkcvKdr9wb2-g_9jLFVn-t_OInwMY7ssaudMUJk3s4`), invited via Members modal, seen live in B's **Pending Invitations** without refresh, joined, and matched across both profiles.
  - Live text message A → B and reply B → A received with **no manual refresh** and **no duplicates** (count `1/1` before and after reload).
  - Real Matrix `$...` `event_id` confirmed flowing through bridge `0.1.5`, firing `POST /_matrix/client/v3/rooms/.../receipt/m.read/$... -> 200` in **both directions**.
  - Typing indicators worked in **both directions** (`A->B=true`, `B->A=true`, `7` `/typing/` HTTP requests observed).
  - Image upload (`qa_img_mxxbj9km.png`) displayed live on B (`naturalWidth > 0`).
  - PDF upload (`qa_doc_mxxbj9km.pdf`) downloaded as valid `%PDF-1.4` blob on B.
  - Non-PDF upload (`qa_notes_mxxbj9km.txt`) displayed with `"Text File"` label and exact matching blob content on B.
  - Browser refresh restored both sessions, room, and message history with **no duplicates**.
  - DM creation, invite, and join succeeded (`!GL9vYhYmFBeLLcm2lWsirdb6fRaFm010vrQJ0ZvqLwA`).

---

## Known Limitations / Remaining Work

1. **Upstream Rust bridge (`github.com/seucra/matrix-sdk-bridge`)**:
   - **Confirmed runtime defect in `0.1.5`:** Synapse logs repeated `POST /_matrix/client/v3/keys/upload -> 400 (One time key signed_curve25519:AAAAAAAAAA0 already exists)` errors because the bridge does not persist its Olm crypto account in IndexedDB across session reloads/re-initialization while reusing the same `device_id`. **Persistent E2EE is NOT functional in `0.1.5`**, even though plaintext messaging, invites, typing, receipts, and media all work.
   - **Confirmed runtime quirk in `0.1.5`:** `send_image()` omits `info.mimetype` on `m.image` events (worked around safely in frontend via magic-byte detection `detectSafeImageMime`).
   - Still missing `0.1.6` exports: `user_id()`, `is_initial_sync_complete()` / sync lifecycle callbacks, `list_invited_rooms()`, dynamic `own_user_id` in `notification.rs`, raw event ID from `send_message()`, `search_users()`, presence, room members, profile lookup, and `mxc://` avatar resolution.
   - Note: Real browser telemetry confirmed bridge `0.1.5` **does** already expose `$...` `event_id` in message payloads (read receipts fired successfully with `200 OK`).
2. **Temporary Direct Matrix HTTP Exceptions** (isolated in `matrixService.ts`):
   - `user_directory/search`
   - `presence/{userId}/status` (GET/PUT)
   - Filtered incremental `/sync` for pending invitations (`fetchInvitedRooms`)
3. **Production Deployment**:
   - `https://matrix.seucra.tech` deployment, TLS, fresh Synapse secrets, registration token hardening, and production smoke test require external server access and approval.
4. **Local Test Accounts**:
   - Verification scripts created temporary local accounts on the Docker Synapse instance (`vig_test_*`, `diag_*`, `cache_*`, `inc_*`, `qa_*`); they exist only in the local Docker Postgres volume.
