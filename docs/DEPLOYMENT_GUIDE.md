# Vigilant NC — Deployment Guide

**Last Updated:** 2026-12-21  
**Target Production Homeserver:** `https://matrix.seucra.tech`  
**Recommended Stack:** Vercel or VPS (Next.js frontend) + VPS (Docker: PostgreSQL 17, Synapse, Caddy/Nginx with HTTPS)

---

## 1. Frontend Environment Variables

Configure the following environment variable on the frontend host (Vercel or VPS):

```dotenv
NEXT_PUBLIC_HOMESERVER_URL=https://matrix.seucra.tech
```

Rules:
- Never hardcode `localhost` in production builds.
- Never place Synapse secrets, database passwords, or access tokens in `NEXT_PUBLIC_*` variables.
- Do not confuse the frontend application URL with the Matrix homeserver URL.

---

## 2. Bridge Package & Build

The frontend currently consumes the published npm package:

```json
"@seucra/matrix-sdk-bridge": "^0.1.5"
```

During `npm install` in `frontend/`, the `postinstall` script copies `node_modules/@seucra/matrix-sdk-bridge/matrix_sdk_bridge_bg.wasm` into `frontend/public/matrix_sdk_bridge_bg.wasm`.

Before upgrading to a future bridge version (e.g. `0.1.6` once published):
1. Verify the version exists on npm (`npm view @seucra/matrix-sdk-bridge versions`).
2. Inspect `matrix_sdk_bridge.d.ts` for breaking changes and new exports (`list_invited_rooms`, `is_initial_sync_complete`, `event_id`, `user_id()`).
3. Run `npm install` so `postinstall` updates `public/matrix_sdk_bridge_bg.wasm`.
4. Confirm SHA-256 of `frontend/public/matrix_sdk_bridge_bg.wasm` matches `node_modules/@seucra/matrix-sdk-bridge/matrix_sdk_bridge_bg.wasm`.
5. Run `npm test`, `tsc --noEmit`, `npm run lint`, and `npm run build` in `frontend/`.

---

## 3. Homeserver Stack (Docker Compose)

`docker-compose.yml` runs only the required services:
- `postgres` (`postgres:17-alpine`) with persistent volume `postgres_data` and health check.
- `synapse` (`matrixdotorg/synapse:latest`) storing media on `./synapse/media_store`.

The previously unused `minio` service (with default `minioadmin` credentials and unpullable `latest` image) has been removed. Preserve `./synapse/media_store` and `postgres_data` in backups.

### Environment Secrets for Production

Create a `.env` file on the VPS (never commit it to Git):

```dotenv
POSTGRES_PASSWORD=<strong-random-password>
```

Generate fresh cryptographic secrets for `synapse/homeserver.yaml` (never reuse example placeholders):

```bash
openssl rand -hex 32   # use separate values for:
                       # - registration_shared_secret
                       # - macaroon_secret_key
                       # - form_secret
```

Also ensure:
- `server_name: "matrix.seucra.tech"` matches your Matrix domain.
- `signing_key_path` points to a generated, backed-up signing key (`synapse/matrix.seucra.tech.signing.key`).
- `database.args.password` matches `POSTGRES_PASSWORD`.
- `synapse/homeserver.yaml`, `*.signing.key`, and `.env` remain excluded by `.gitignore`.

---

## 4. Registration Security

Do **not** leave unrestricted open registration enabled in production:
- Prefer **registration tokens** (`registration_requires_token: true`) for inviting friends/team members, **or**
- Set `enable_registration: false` after creating initial accounts and create additional users via Synapse admin tooling (`register_new_matrix_user`).

Never expose `registration_shared_secret` to the frontend.

---

## 5. Reverse Proxy & HTTPS

Expose Synapse on `https://matrix.seucra.tech` behind Caddy or Nginx with TLS certificates (do **not** expose raw HTTP port 8008 publicly).

Example **Caddyfile** for `matrix.seucra.tech`:

```caddy
matrix.seucra.tech {
    reverse_proxy localhost:8008
}
```

Ensure:
- HTTPS is enforced with valid TLS certificates.
- Matrix Client-Server API routes (`/_matrix/*`) are proxied with request body sizes large enough for media uploads (e.g. `client_max_body_size 30M;` in Nginx, since the frontend allows up to 25 MB attachments).
- Synapse returns appropriate CORS headers for the frontend origin (Synapse enables Matrix CS API CORS by default).
- If serving the frontend on a custom server, serve `.wasm` files with `Content-Type: application/wasm`.

---

## 6. Post-Deployment Verification Checklist

- [ ] `https://matrix.seucra.tech/_matrix/client/versions` returns `200 OK` over TLS.
- [ ] Frontend loads without WASM or MIME errors in browser DevTools.
- [ ] `NEXT_PUBLIC_HOMESERVER_URL` points to `https://matrix.seucra.tech`.
- [ ] No secrets appear in `git status`, `git ls-files`, browser console, or frontend bundles.
- [ ] Open registration is disabled or protected by registration tokens.
- [ ] Two independent production accounts can register/log in, create rooms, accept invites, exchange messages, and share images/files.
- [ ] PostgreSQL volume (`postgres_data`) and Synapse media directory (`synapse/media_store`) are backed up.
