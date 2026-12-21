# Vigilant NC — Testing Guide

**Last Updated:** 2026-12-21  
**Frontend Package:** `frontend` (Next.js 16, React 19, TypeScript)  
**Bridge Package:** `@seucra/matrix-sdk-bridge@0.1.6`

---

## 1. Local Setup

### Prerequisites
- Node.js 22+ and `npm`
- Docker Desktop (for local PostgreSQL + Synapse)

### Start Local Matrix Homeserver

```powershell
docker compose up -d postgres synapse
curl http://localhost:8008/_matrix/client/versions
```

Confirm PostgreSQL is healthy and Synapse returns JSON containing `"versions"`.

### Configure Frontend Environment

Ensure `frontend/.env.local` exists (never committed):

```dotenv
NEXT_PUBLIC_HOMESERVER_URL=http://localhost:8008
```

### Install Dependencies and Start Frontend

```powershell
Set-Location frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## 2. Static & Automated Checks

Run inside `frontend/`:

```powershell
npm test
node ./node_modules/typescript/bin/tsc --noEmit
npm run lint
npm run build
```

What `npm test` covers (`frontend/tests/matrixPayload.test.mjs`):
- Matrix user ID, room ID (including v12 room IDs without `:domain`), and event ID validation.
- Directory normalization and safe HTTP avatar URL validation.
- Presence normalization and display-status mapping.
- History and live sync message payload normalization (including nullable optional fields and real `event_id` preference).
- Joined room, direct message, and pending invitation (`parseInvitedRoomsFromSync`) parsing.
- Message sorting, deduplication, and stable ID generation.
- Safe file attachment MIME inference, labels, blocked executable/active extensions, and binary magic-byte verification (images, PDF, ZIP/OOXML, GZIP).
- Persistent-session vault record validation and most-recent-session selection (`matrixSessionPayload.test.mjs`).

---

## 3. Two-Account Browser Integration Test

Use two isolated browser profiles so the tab cache, IndexedDB session vault, and Matrix sessions do not collide:
- **Browser 1:** Normal Chrome/Edge window (Account A)
- **Browser 2:** Incognito / Private window or separate profile (Account B)

### Checklist
1. Register Account A on `/register` → verify redirect to `/dashboard` and real `@user:server` ID.
2. Register Account B in Browser 2 → verify redirect to `/dashboard` and real `@user:server` ID.
3. Log out and log back in with both accounts to verify `/login`.
4. In Browser 1, click **+** next to **Channels**, create a new room, and verify the URL uses the encoded real Matrix room ID (`!roomid...`).
5. Click **Members**, enter Account B's full Matrix user ID (`@user:server`), and click **Invite**.
6. In Browser 2, wait up to 10 seconds for the quiet invitation refresh (or reload). Verify **Pending Invitations** displays the room name and Account A's Matrix ID.
7. Click **Join** in Browser 2. Confirm both users are in the same room.
8. Send a text message from Account A; confirm Account B receives it without refreshing.
9. While Account B types, verify typing notice behavior via the bridge `0.1.6` `on_typing` callback.
10. Reply from Account B; confirm Account A receives the reply with no duplicates.
11. Send a **PNG/JPEG image**, a **PDF file**, and a **non-PDF file (e.g. `.txt` or `.zip`)**. Verify each renders with the correct filename/type label and downloads cleanly.
12. Open a Direct Message using **+** next to **Direct Messages** by entering Account B's exact Matrix ID. Confirm Account B receives a pending DM invite and both can exchange messages.
13. Refresh both browsers. Confirm sessions restore from the tab cache, rooms reload, and message history loads from Synapse. Then fully close and reopen each browser profile (clearing `sessionStorage`) and confirm the session is restored from the IndexedDB vault without a new login — see section 5.2.
14. Click **Members → Leave Room** in a test room and confirm removal from the sidebar.
15. Test failure cases:
    - Wrong password on `/login` → explicit error message.
    - Invalid Matrix ID when inviting or starting a DM → explicit validation error.
    - Blocked file type (e.g. `.html` or `.svg`) → rejected with clear error.
    - Homeserver stopped → visible connection/network error (never fake login).

---

## 4. Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| `Set NEXT_PUBLIC_HOMESERVER_URL...` | Missing `frontend/.env.local` | Create `frontend/.env.local` with `NEXT_PUBLIC_HOMESERVER_URL`. |
| `WASM initialization failed` | Missing `frontend/public/matrix_sdk_bridge_bg.wasm` | Run `npm install` in `frontend/` so `postinstall` copies the WASM file. |
| Pending invitation does not appear immediately | Invitation polling cycle has not run yet | Bridge `0.1.6` `list_invited_rooms()` is used natively; wait up to 10 seconds for the quiet refresh, or refresh the tab. |
| `Read receipts` not sent | Bridge payload lacks a real `event_id` | Receipts only fire for `$...` IDs. Confirmed working in the 2026-12-21 Chrome E2E test (`200 OK`) with bridge `0.1.6`. |
| `POST /_matrix/client/v3/keys/upload -> 400` in DevTools | Device ID reused without persisted Olm keys (bridge `0.1.5` behaviour) | Fixed in bridge `0.1.6` with IndexedDB persistence; the 2026-12-21 E2EE test recorded zero 4xx errors. If it reappears, verify `MatrixBridge.init_with_store()` is used with a stable store name. |
| Image shows `"Matrix media could not be displayed"` | `m.image` event lacks `info.mimetype` | Bridge `0.1.6` populates it; the frontend also detects allowed raster formats via `detectSafeImageMime(bytes)`. Rebuild/restart if a stale bundle is served. |
| Session lost after closing the browser | IndexedDB vault cleared or unavailable | Sign in required. The vault is `vigilant-matrix-session` / `sessions`; confirm IndexedDB is enabled and the profile was not cleared. localStorage is never used. |
| No encrypted-room option in the create dialog | Bridge `0.1.6` has no encrypted-room API | Expected. Do not enable/enable-after-creation as a workaround. See `docs/UPSTREAM_BRIDGE_REQUEST.md`. |
| `Synapse unreachable` | Docker container still starting or stopped | Check `docker ps` and `docker logs --tail 30 matrix-synapse`. |
| `Room ID` route fails | Unencoded `!` or `:` in URL | Navigate through the sidebar; Vigilant encodes room IDs via `encodeURIComponent`. |

---

## 5. Latest Verification Snapshot (2026-12-21 — v0.1.6)

### 5.1 Current static/live status

- **Bridge:** `@seucra/matrix-sdk-bridge@0.1.6` (WASM SHA-256 `9D4840B1750AA21540FD3FDD49BFA809395F9AAF70F6C0E6118ED4C6C95769B4`).
- **Environment:** Local Docker Synapse (`http://localhost:8008`) + Next.js production build (`next start`) + two isolated Chrome contexts.
- **Full Two-Profile App Regression:** **20/20 checks passed** (including native `list_invited_rooms()`, real `SYNCED` status from `on_sync_status()`, DM classification under `DIRECT MESSAGES`, reload restoration after `syncStatus === "connected"`, PNG/PDF/TXT media, typing, read receipts, and **0 `/keys/upload` 4xx errors**).
- **E2EE Persistence Test (persistent Chrome profiles, `m.megolm.v1.aes-sha2` room):** **12/14 passed, 2 transient timing checks confirmed decrypted on reload** — ciphertext verified on Synapse (`m.room.encrypted`), same `device_id` preserved across reload and full browser close/reopen, all old and new encrypted messages decrypted after reload and restart, and **0 `/keys/upload` HTTP 400 errors**.
- **Static checks:** `npm test` **22/22 passed**, `tsc --noEmit` **0 errors**, `npm run lint` **0 errors/warnings**, `npm run build` **PASS**.
- **Re-run after the persistent-session change:** `npm test` **24/24**, `tsc --noEmit` **0 errors**, `npm run lint` **0 errors/warnings**, `npm run build` **PASS** (9 routes). Live two-profile and E2EE results above predate that change and must be re-run.
- **Untested / Remaining:** New IndexedDB vault path against a live homeserver (Docker daemon unavailable), encrypted-room creation UI (bridge `create_room(name)` takes no encryption flag — see `docs/UPSTREAM_BRIDGE_REQUEST.md`), live production `https://matrix.seucra.tech`, and full interactive Leave-room click flow in the automated script.

### 5.2 Browser-restart persistent-session regression (run before deployment)

1. Start Synapse and the frontend as in sections 1–3; sign in as Account A in a persistent Chrome profile.
2. In DevTools → Application, confirm:
   - `sessionStorage` has `matrix_session`, `matrix_store_name`, `matrix_session_key`;
   - IndexedDB has database `vigilant-matrix-session` → store `sessions` → one record keyed by the real `@user:server` ID;
   - **no** token appears in `localStorage` (this must remain empty of Matrix data).
3. Record the Matrix device ID from Synapse (`GET /_matrix/client/v3/devices`) and the IndexedDB store name.
4. Fully close the browser process (not just reload the tab), then reopen the same profile and navigate to `/dashboard`.
5. Confirm: no login screen, the same user and device ID, the same IndexedDB crypto store, rooms and history restored, and no new `/keys/upload` 400s.
6. Open DevTools → Network and send a message in an existing encrypted room; confirm the event is `m.room.encrypted` on the server and decrypts locally.
7. Click **Log out** and confirm: tab cache keys removed, the `sessions` record deleted, the bridge IndexedDB databases for that store removed (best effort), and the Synapse device invalidated. A subsequent browser restart must show the login screen.
