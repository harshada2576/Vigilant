# Vigilant NC — Implementation Plan

**Created:** 2026-12-21  
**Branch:** `docs/refresh-and-ignore-rules-2026-11-10`  
**Installed Bridge:** `@seucra/matrix-sdk-bridge@0.1.5` (latest published on npm; `0.1.6` is not published)  
**Local Homeserver:** Synapse running in Docker at `http://localhost:8008` (PostgreSQL 17 backend)

---

## 1. Repository Audit Summary (vs. Historical Audit)

### Already Completed Prior to This Session
- Mock data (`MOCK_USERS`, `MOCK_ROOMS`, `MOCK_MESSAGES`), hardcoded accounts, and localStorage-only auth/registration have already been removed from `frontend/src/services/matrixService.ts`.
- Hardcoded `:localhost` Matrix user ID constructions have already been removed from `frontend/src/`.
- `frontend/src/app/dashboard/page.tsx` no longer shows hardcoded `Devices Verified: 1 / 1`.
- `frontend/src/components/dashboard/ChatWindow.tsx` no longer runs a 1-second localStorage polling loop.
- `createRoom()` uses the real room ID returned by `bridge.create_room()` / `bridge.get_or_create_direct_message()`.
- `on_message` already reads live Zustand state via `useMatrixStore.getState()`.
- `isEncrypted` is no longer inferred from attachment metadata (`message_uri` / `mime_type`).
- Real binary uploads (`new Uint8Array(await file.arrayBuffer())`) and `get_media()` downloads are wired.
- `homeserver.yaml.example` already uses placeholder values instead of real secrets.

### Preserved Uncommitted User Changes
- `frontend/src/app/dashboard/c/[channelId]/page.tsx`: `decodeURIComponent` on route param.
- `frontend/src/app/dashboard/dm/[roomId]/page.tsx`: `decodeURIComponent` on route param.
- `frontend/src/services/matrixPayload.mjs`: Matrix v12 room ID support (optional `:server` suffix) and nullable `media_source`, `mime_type`, `targets`.
- `frontend/src/services/matrixService.ts`: quiet periodic room refresh (`scheduleRoomRefresh`), object-or-string `on_message` parsing, room refresh when messages arrive for unknown rooms.
- `frontend/tests/matrixPayload.test.mjs`: tests for v12 room IDs and nullable optional fields.

### Critical Repository Constraint: Rust Bridge Source Location
- `matrix-sdk-bridge/src/` and `matrix-sdk-bridge/Cargo.toml` are **not present** in this working tree; they were removed in commit `a4be1aa4` and the package is maintained separately at `https://github.com/seucra/matrix-sdk-bridge`.
- Published npm versions of `@seucra/matrix-sdk-bridge`: `0.1.0`, `0.1.1`, `0.1.4`, `0.1.5` (`latest: 0.1.5`). Version `0.1.6` does not exist.
- `frontend/public/matrix_sdk_bridge_bg.wasm` matches `frontend/node_modules/@seucra/matrix-sdk-bridge/matrix_sdk_bridge_bg.wasm` (SHA-256: `18A23C3F80004DAAE5FA9EEB8C353A651ED1D4AC0B39F70B74DD539B3B58FF15`).
- Therefore, Rust bridge source changes cannot be applied in this repo directly without resurrecting an obsolete snapshot. We preserve `@seucra/matrix-sdk-bridge@0.1.5`, document the exact missing upstream bridge APIs, and use minimal, strictly validated, isolated direct Matrix Client-Server HTTP requests in `matrixService.ts` only where bridge `0.1.5` lacks an equivalent (matching the existing pattern for `searchUsers` and `getUserPresence`/`setUserPresence`).

---

## 2. Confirmed Problems to Fix Now

| # | Priority | Area | Problem | Planned Fix |
|---|---|---|---|---|
| 1 | CRITICAL | Routing | `layout.tsx` pushes raw `room.id` (containing `!` and `:`) and compares raw `pathname === \`/dashboard/c/${room.id}\``, breaking active-state highlight and routing for encoded room IDs. | Encode with `encodeURIComponent(room.id)` on navigation; decode route segment when matching `pathname`. |
| 2 | HIGH | Invitations | Bridge `0.1.5` has no `list_invited_rooms()` and the UI has no Pending Invitations section, Join/Decline actions, or Join-by-ID action. | Add isolated filtered `GET /_matrix/client/v3/sync?timeout=0` invite fetcher in `matrixService.ts`, store `invitedRooms` in Zustand, add Pending Invitations UI using bridge `join_room()` / `leave_room()`. |
| 3 | HIGH | Typing indicators | `on_typing` and `sendTypingNotice` exist in `matrixService.ts`, but `ChatWindow.tsx` never sends typing notices or renders `typingUsers`. | Wire throttled/debounced `sendTypingNotice(roomId, true/false)` in `ChatWindow.tsx` and render active typing participants (excluding current user). |
| 4 | HIGH | Read receipts & `event_id` | `matrixPayload.mjs` ignores `event_id` even if the bridge provides it, and `ChatWindow.tsx` never calls `markAsRead()`. | Extract/validate `event_id` in `matrixPayload.mjs`, prefer real `event_id` over fingerprint when present, and call `markAsRead(roomId, latestEventId)` only for real `$...` event IDs without duplicate requests. |
| 5 | HIGH | Media sharing | `ChatWindow.tsx`, `matrixService.ts`, `matrixPayload.mjs`, and `chat-bubble.tsx` restrict file attachments to PDF only and hardcode `"PDF Document"` / `"document.pdf"`. Preview uses `FileReader.readAsDataURL` instead of revocable object URLs. | Support safe common attachment types (images, PDF, TXT, CSV, JSON, MD, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, etc.) while still blocking active/executable types (`text/html`, `image/svg+xml`, scripts). Derive labels and download names from actual `mimeType`/`fileName`. Use revocable object URLs for pending previews. |
| 6 | HIGH | Room management | `ChatWindow.tsx` Members modal lacks a Leave Room action; `layout.tsx` DM modal/room creation should refresh room list after DM creation and support joining by room ID/alias. | Add Leave Room confirmation button calling `matrixService.leaveRoom()`. Refresh rooms after DM creation. Support joining a room by ID/alias in UI. |
| 7 | HIGH | Security / Config | `docker-compose.yml` still defines unused `minio` service with `minioadmin`/`minioadmin` and unpullable `minio/minio:latest` image; Synapse uses `media_store_path: /data/media_store`. | Remove unused `minio` service and `minio_data` volume from `docker-compose.yml` while keeping Postgres + Synapse persistent volumes intact. Document production secret rotation & token-based registration. |
| 8 | MEDIUM | State & Cleanup | `logout()` resets store cleanly; ensure pending invite state, typing state, and object URLs are cleaned up; ensure `setRooms`/`addRoom` never drop distinct rooms with missing DM metadata; clarify `isConnecting`/`syncStatus` semantics. | Audit and tighten `matrixStore.ts` and `ChatWindow.tsx` cleanup paths. |
| 9 | MEDIUM | Packaging | Root `package.json` duplicates `@seucra/matrix-sdk-bridge`. Keep `frontend/package.json` pinned cleanly to `^0.1.5` (do not reference nonexistent `^0.1.6`). | Document exact packaging and upstream upgrade checklist; verify `frontend` install/build/test cleanly. |

---

## 3. Required Upstream Bridge API Changes (in `github.com/seucra/matrix-sdk-bridge`)

These cannot be implemented directly in this repo because the Rust source is in the external bridge repository:
1. `user_id()` getter on `MatrixBridge` (currently frontend reads `user_id` from `export_session()`).
2. `is_initial_sync_complete()` / sync lifecycle callback (`connected`, `syncing`, `disconnected`, `error`, `initial_sync_complete`).
3. `list_invited_rooms()` returning room ID, name, inviter, and DM hint.
4. IndexedDB persistence verification (ensure `indexeddb_store` is configured in `Client::builder()` and verify E2EE device persistence across browser reload).
5. `notification.rs` ownership check: fetch `client.user_id()` dynamically inside the event handler rather than capturing before login.
6. `send_message()` returning raw Matrix event ID (`$...`) consistently with `send_image()` / `send_file()`.
7. Include `event_id` on `JsMessage` (both `on_message` and `get_room_history` / `load_more_history`).
8. Include `m.direct` account data updates in `create_direct_message()` and reuse existing DMs.
9. Proper MIME/size/filename metadata on uploaded media and media retrieval.
10. `search_users()`, `get_presence()`, `set_presence()`, `get_room_members()`, `get_profile()`, `mxc://` avatar resolution, and callback unregister/dispose.

---

## 4. Dependency Order

1. `frontend/src/types/matrix.ts` & `frontend/src/services/matrixPayload.mjs` (+ `.d.mts` & tests).
2. `frontend/src/store/matrixStore.ts` (`invitedRooms`, safe room dedup, typing cleanup).
3. `frontend/src/services/matrixService.ts` (invitations via filtered sync, `joinRoom`, `declineInvitation`, `event_id`, broader safe media validation, clean `createRoom`/`logout`/refresh).
4. `frontend/src/app/dashboard/layout.tsx` (URL encoding/decoding, Pending Invitations UI, Join by ID/alias).
5. `frontend/src/components/dashboard/ChatWindow.tsx` (typing indicators, read receipts, broader attachments + object URL cleanup, Leave Room button).
6. `frontend/src/components/ui/chat-bubble.tsx` (dynamic file type label & filename, non-PDF download support, object URL cleanup).
7. `docker-compose.yml` & `homeserver.yaml.example` cleanup/verification.
8. Documentation (`IMPLEMENTATION_PROGRESS.md`, `TESTING_GUIDE.md`, `DEPLOYMENT_GUIDE.md`, `DEVELOPER_A_HANDOFF.md` note).
9. Verification: unit tests, `tsc --noEmit`, ESLint, `next build`, and live two-account verification against local Synapse `http://localhost:8008`.

---

## 5. Testing Strategy

- **Static & Unit:** `npm test` (expanded `matrixPayload.test.mjs`), `npx tsc --noEmit`, `npm run lint`, `npm run build` in `frontend/`.
- **Live Local Synapse Verification:** Two independent real accounts on `http://localhost:8008` verifying registration, login, room creation, invite, pending invite detection, join, DM (`m.direct`), live message exchange, `event_id`, deduplication, typing notices, read receipts, image/PDF/TXT upload & download, and history persistence.
- **Honest Gaps:** Any check requiring upstream Rust bridge `0.1.6` source changes, live production `https://matrix.seucra.tech`, or manual interactive browser verification that cannot be automated will be explicitly marked `NOT VERIFIED` or `NOT RUN`.

---

## 6. Deployment Blockers

1. Production `homeserver.yaml` must use fresh cryptographically generated secrets and token/disabled registration (not open registration).
2. Upstream `@seucra/matrix-sdk-bridge@0.1.6` is not yet published with `list_invited_rooms()`, sync lifecycle callbacks, `event_id` in message payloads, and verified IndexedDB E2EE persistence.
3. Production `https://matrix.seucra.tech` DNS, TLS, reverse proxy, CORS, and frontend env var deployment are external infrastructure items requiring verification/approval.
