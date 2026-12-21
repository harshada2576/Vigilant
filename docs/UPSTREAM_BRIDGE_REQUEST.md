# Upstream Bridge Change Request — Encrypted Room Creation & Room Encryption State

**Target repository:** `https://github.com/seucra/matrix-sdk-bridge`
**Target version:** next release after `v0.1.6`
**Requested by:** Vigilant NC frontend integration
**Status:** REQUESTED — not available in `v0.1.6`; no frontend workaround is implemented.

---

## 1. Problem

Vigilant advertises end-to-end encryption, but the published bridge API cannot create an
encrypted room and cannot report whether a room is encrypted. The frontend must not
pretend a room is encrypted, and it must never create a room unencrypted and then try to
enable encryption afterwards (that leaves a window where plaintext/history metadata can
be visible to the homeserver and does not retroactively protect earlier events).

### Evidence from the installed `v0.1.6` package

Authoritative declarations (`frontend/node_modules/@seucra/matrix-sdk-bridge/matrix_sdk_bridge.d.ts`):

```ts
create_direct_message(user_id_str: string): Promise<string>;
create_room(name: string): Promise<string>;
```

There is no `encrypted` parameter, no `create_room_encrypted`, and no room-state getter.
The room payload type in upstream `src/types.rs` is:

```rust
#[derive(Serialize)]
pub struct JsRoom {
    pub room_id: String,
    pub name: String,
}
```

`list_joined_rooms()`, `list_direct_messages()` and `list_invited_rooms()` therefore carry
no encryption field. Upstream `src/rooms.rs` at tag `v0.1.6` builds creation requests as:

```rust
let mut request = CreateRoomRequest::new();
request.name = Some(name.to_string());
let room = self.client.create_room(request).await...
```

No `initial_state` event of type `m.room.encryption` is added. The string
`m.room.encryption` exists in the WASM binary only as part of the vendored Matrix SDK,
not as a reachable JavaScript-facing API.

---

## 2. Requested API additions

### 2.1 Create an encrypted room atomically

Add a dedicated method (a separate method is preferred over an optional options object
because `wasm_bindgen` does not expose ergonomic optional object arguments):

```ts
create_room_encrypted(name: string): Promise<string>;
```

Implementation requirement: include an `m.room.encryption` initial-state event in the
**same** `CreateRoomRequest`, using algorithm `m.megolm.v1.aes-sha2`. Do **not** create the
room first and send the encryption state event afterwards. Return the real room ID.

### 2.2 Encrypted direct messages

Add an encrypted DM variant, or an explicit flag, so DMs can be created encrypted at
creation time as well:

```ts
create_direct_message_encrypted(user_id_str: string): Promise<string>;
get_or_create_direct_message_encrypted(user_id_str: string): Promise<string>;
```

### 2.3 Report room encryption state

Add a getter backed by the room's actual state, not a frontend guess:

```ts
is_room_encrypted(room_id: string): Promise<boolean>;
get_room_encryption_algorithm(room_id: string): Promise<string | undefined>;
```

Extend every room-shaped payload with a derived field so the frontend can render badges
without an N+1 call per room:

```rust
#[derive(Serialize)]
pub struct JsRoom {
    pub room_id: String,
    pub name: String,
    pub is_encrypted: bool,
}
```

Apply the same field to `JsInvitedRoom` so pending encrypted invitations are labelled
correctly.

---

## 3. Acceptance criteria

1. `create_room_encrypted("name")` returns a valid `!room:server` ID whose creation event
   contains `m.room.encryption` with `algorithm: "m.megolm.v1.aes-sha2"`.
2. Inspecting Synapse room state immediately after creation shows the encryption event;
   there is never an unencrypted creation window.
3. `is_room_encrypted(roomId)` returns `true` for those rooms after `initial_sync_complete`
   and `false` for rooms with no encryption state event. It must not throw for a room the
   user has left.
4. `list_joined_rooms()`, `list_direct_messages()` and `list_invited_rooms()` include
   `is_encrypted` in every JSON record, and existing parsers remain backwards compatible
   when the field is absent.
5. Encrypted DM creation satisfies criteria 1–2 for the `is_direct` room flag as well.
6. Two-account verification: A creates an encrypted room, invites B, B joins, both exchange
   messages; Synapse stores `m.room.encrypted` ciphertext only (no plaintext body), and
   both clients decrypt successfully after a full browser restart with the same device ID.
7. Release publishes a new npm version, updates `CHANGELOG.md` and `matrix_sdk_bridge.d.ts`,
   and provides the WASM SHA-256 for frontend pinning/verification.

---

## 4. Frontend behaviour until this ships

- Room creation remains `create_room(name)` and is explicitly **unencrypted**. The UI does
  not expose a "create encrypted room" toggle, because such a toggle could not honour its
  promise.
- The existing `E2E Encrypted` badge in `ChatWindow.tsx` is driven by `room.isEncrypted`
  and stays hidden when the bridge provides no encryption state. It is never synthesized
  from room names, topics, or message content.
- E2EE persistence (same device ID, same IndexedDB crypto store, decryption after reload
  and browser restart) is supported for rooms that are encrypted externally/on Synapse;
  it is verified directly against the bridge, not through a creation button.
- Direct HTTP exceptions for directory search and presence remain isolated in
  `matrixService.ts` until upstream exposes equivalent bridge methods.

Once the API above ships, the frontend change is small: pass the encrypted variant from
the create-room dialog, populate `isEncrypted` from the bridge field, and add a two-profile
test that asserts ciphertext on Synapse plus post-restart decryption.
