"use client";

import * as React from "react";
import { AlertCircle, ArrowRight, Loader2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMatrixStore, type Room, type User } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { isMatrixUserId } from "@/services/matrixPayload.mjs";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import type { MatrixPresence } from "@/types/matrix";
import { roomHref } from "./rooms";

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex gap-2 rounded-xl border border-destructive/40 p-3 text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

function useOpenRoom(onClose: () => void) {
  const router = useRouter();
  return (room: Pick<Room, "id" | "type">) => {
    useMatrixStore.getState().setActiveRoomId(room.id);
    router.push(roomHref(room));
    onClose();
  };
}

export function PresenceCheck({ userId }: { userId: string }) {
  const [result, setResult] = React.useState<{ loading: boolean; presence?: MatrixPresence; status?: User["status"]; message?: string; error?: string }>({ loading: false });
  const load = async () => {
    setResult({ loading: true });
    try {
      const snapshot = await matrixService.getUserPresence(userId);
      setResult({ loading: false, presence: snapshot.presence, status: snapshot.status, message: snapshot.statusMessage });
    } catch (error) {
      setResult({ loading: false, error: error instanceof Error ? error.message : "Presence could not be loaded." });
    }
  };
  return (
    <div className="space-y-2">
      {result.presence && (
        <p role="status">
          Presence when checked: <strong className="capitalize">{result.status ?? result.presence}</strong>
          {result.message && <span className="block text-muted-foreground">{result.message}</span>}
        </p>
      )}
      {result.error && <ErrorNote>{result.error}</ErrorNote>}
      <button type="button" className="pill pill-line" disabled={result.loading} onClick={() => void load()}>
        {result.loading ? "Checking…" : result.presence ? "Check again" : "Check presence"}
      </button>
    </div>
  );
}

export function NewMessageDialog({ initialQuery, onClose }: { initialQuery: string; onClose: () => void }) {
  const currentUser = useMatrixStore((state) => state.currentUser);
  const [query, setQuery] = React.useState(initialQuery);
  const [search, setSearch] = React.useState<{ query: string; results: User[]; error?: string } | null>(null);
  const [error, setError] = React.useState("");
  const [opening, setOpening] = React.useState<string | null>(null);
  const [profile, setProfile] = React.useState<string | null>(null);
  const open = useOpenRoom(onClose);
  const trimmed = query.trim();
  const searching = Boolean(trimmed) && search?.query !== trimmed;
  const results = trimmed && search?.query === trimmed ? search.results : [];

  React.useEffect(() => {
    if (!trimmed) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const found = await matrixService.searchUsers(trimmed);
        if (active) setSearch({ query: trimmed, results: found.filter((u) => u.id.toLowerCase() !== currentUser?.id.toLowerCase()) });
      } catch (caught) {
        if (active) setSearch({ query: trimmed, results: [], error: caught instanceof Error ? caught.message : "Directory search failed." });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmed, currentUser]);

  const start = async (target: string) => {
    const value = target.trim();
    if (!value || opening) return;
    setError("");
    setOpening(value);
    try {
      open(await matrixService.createRoom(value, "dm"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open this conversation.");
      setOpening(null);
    }
  };

  const exact = isMatrixUserId(trimmed) && !results.some((u) => u.id.toLowerCase() === trimmed.toLowerCase());

  return (
    <Modal isOpen onClose={onClose} title="New message">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void start(trimmed);
        }}
        className="space-y-3 pb-3"
      >
        <label htmlFor="dm-target" className="block text-muted-foreground">Search your server&apos;s directory, or enter a full Matrix ID.</label>
        <input id="dm-target" autoFocus className="field" autoCapitalize="none" spellCheck={false} value={query} onChange={(e) => { setQuery(e.target.value); setError(""); }} />
        {(error || search?.error) && <ErrorNote>{error || search?.error}</ErrorNote>}

        <div aria-live="polite" className="min-h-40 space-y-1">
          {searching && (
            <p className="flex items-center gap-2 p-3 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Searching…
            </p>
          )}
          {!trimmed && <p className="p-3 text-muted-foreground">Results appear as you type.</p>}
          {!searching && trimmed && results.length === 0 && !exact && !search?.error && (
            <p className="p-3 text-muted-foreground">Nobody matches “{trimmed}”. A full ID like @name:server.org works even if the directory doesn&apos;t list them.</p>
          )}
          {exact && (
            <button type="submit" disabled={Boolean(opening)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-muted p-3 text-left font-semibold">
              <span className="min-w-0 truncate">Message {trimmed}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </button>
          )}
          {results.map((user) => (
            <div key={user.id}>
              <div className="flex items-center gap-1 rounded-xl hover:bg-muted">
                <button type="button" disabled={Boolean(opening)} onClick={() => void start(user.id)} className="flex min-w-0 flex-1 items-center gap-3 p-2 text-left">
                  <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{user.name}</span>
                    <span className="block truncate text-muted-foreground">{user.id}</span>
                  </span>
                  {opening === user.id && <Loader2 className="ml-auto size-4 animate-spin" aria-label="Opening" />}
                </button>
                <button type="button" className="icon-btn" aria-label={`Profile of ${user.id}`} aria-expanded={profile === user.id} onClick={() => setProfile(profile === user.id ? null : user.id)}>
                  <UserRound className="size-4" />
                </button>
              </div>
              {profile === user.id && (
                <div className="ml-13 pb-3 pt-1">
                  <PresenceCheck userId={user.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
}

export function NewRoomDialog({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = React.useState<"create" | "join">("create");
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const open = useOpenRoom(onClose);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      open(mode === "create" ? await matrixService.createRoom(value, "channel") : await matrixService.joinRoom(value));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The homeserver could not complete this.");
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Rooms">
      <div role="group" aria-label="Create or join" className="mb-4 grid grid-cols-2 rounded-full bg-muted p-1">
        {(["create", "join"] as const).map((item) => (
          <button key={item} type="button" aria-pressed={mode === item} onClick={() => { setMode(item); setValue(""); setError(""); }} className={`rounded-full py-2 font-semibold transition-colors ${mode === item ? "bg-foreground text-background" : ""}`}>
            {item === "create" ? "Create a room" : "Join a room"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3 pb-3">
        <label htmlFor="room-value" className="block font-semibold">{mode === "create" ? "Room name" : "Room address or ID"}</label>
        <input id="room-value" autoFocus className="field" value={value} onChange={(e) => { setValue(e.target.value); setError(""); }} />
        {mode === "create" && <p className="text-muted-foreground">New rooms are not end-to-end encrypted. Invite people from the room&apos;s details once it exists.</p>}
        {error && <ErrorNote>{error}</ErrorNote>}
        <button type="submit" className="pill pill-ink w-full disabled:opacity-50" disabled={busy || !value.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {mode === "create" ? (busy ? "Creating…" : "Create room") : busy ? "Joining…" : "Join room"}
        </button>
      </form>
    </Modal>
  );
}
