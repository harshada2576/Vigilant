# Vigilant NC — Testing Guide

**Last Updated:** 2026-12-21  
**Frontend Package:** `frontend` (Next.js 16, React 19, TypeScript)  
**Bridge Package:** `@seucra/matrix-sdk-bridge@0.1.5`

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

---

## 3. Two-Account Browser Integration Test

Use two isolated browser profiles so `sessionStorage` and Matrix sessions do not collide:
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
9. While Account B types, verify typing notice behavior (note: verify with bridge `0.1.5` `on_typing` callbacks).
10. Reply from Account B; confirm Account A receives the reply with no duplicates.
11. Send a **PNG/JPEG image**, a **PDF file**, and a **non-PDF file (e.g. `.txt` or `.zip`)**. Verify each renders with the correct filename/type label and downloads cleanly.
12. Open a Direct Message using **+** next to **Direct Messages** by entering Account B's exact Matrix ID. Confirm Account B receives a pending DM invite and both can exchange messages.
13. Refresh both browsers. Confirm sessions restore from `sessionStorage`, rooms reload, and message history loads from Synapse.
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
| Pending invitation does not appear immediately | Bridge `0.1.5` lacks invite push events | Wait up to 10 seconds for the filtered `/sync` refresh cycle, or refresh the tab. |
| `Read receipts` not sent | Bridge `0.1.5` may omit `event_id` in message payloads | Verify whether the bridge payload contains `event_id`; receipts only fire for real `$...` event IDs. *(Confirmed working in 2026-12-21 Chrome E2E test with `200 OK`.)* |
| `POST /_matrix/client/v3/keys/upload -> 400` in DevTools | Bridge `0.1.5` does not persist Olm keys in IndexedDB while reusing `device_id` | Known upstream bridge issue (`github.com/seucra/matrix-sdk-bridge`); plaintext chat works, persistent E2EE requires upstream fix. |
| Image shows `"Matrix media could not be displayed"` | Bridge `0.1.5` omits `info.mimetype` on `m.image` events | Frontend now detects allowed raster formats via `detectSafeImageMime(bytes)`. Rebuild/restart frontend if stale bundle is served. |
| `Synapse unreachable` | Docker container still starting or stopped | Check `docker ps` and `docker logs --tail 30 matrix-synapse`. |
| `Room ID` route fails | Unencoded `!` or `:` in URL | Navigate through the sidebar; Vigilant encodes room IDs via `encodeURIComponent`. |

---

## 5. Latest Real-World Verification Snapshot (2026-12-21)

- **Environment:** Local Docker Synapse (`http://localhost:8008`) + Next.js production build (`http://localhost:3000`) + two isolated Playwright Chrome contexts.
- **Result:** **19/19 checks passed** (registration/auth, user ID display, room create, invite, live pending-invite detection, join, matching room ID, live A→B & B→A messaging, real `$...` `event_id` & read receipts in both directions, no duplicates before/after reload, typing indicators in both directions, PNG display, PDF download, TXT label & download, reload session/history restore, DM create/invite/join).
- **Static checks:** `npm test` **20/20 passed**, `tsc --noEmit` **0 errors**, `npm run lint` **0 errors/warnings**, `npm run build` **PASS**.
- **Unverified / Upstream:** Persistent E2EE (blocked by bridge `0.1.5` `keys/upload -> 400` missing IndexedDB crypto persistence), outbound `m.image` `info.mimetype` metadata (upstream bridge omits it; frontend mitigates via magic-byte detection), and production `https://matrix.seucra.tech`.
