"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, Loader2, Search, SquarePen, Plus, X } from "lucide-react";
import { useMatrixStore, type Message, type Room } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { Avatar } from "@/components/ui/avatar";
import { VigilantLogo } from "@/components/brand/VigilantLogo";
import { useOnline } from "@/lib/useOnline";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./AccountMenu";
import { ShellContext } from "./ShellContext";
import { roomHref, roomName } from "./rooms";

export function SyncStatus() {
  const online = useOnline();
  const mode = useMatrixStore((state) => state.connectionMode);
  const sync = useMatrixStore((state) => state.syncStatus);
  const [label, tone] = !online
    ? ["Offline", "bg-warn"]
    : mode === "error" || sync === "error"
      ? ["Sync error", "bg-destructive"]
      : mode === "authenticated" && sync === "connected"
        ? ["Synced", "bg-ok"]
        : mode === "disconnected" || sync === "disconnected"
          ? ["Disconnected", "bg-warn"]
          : ["Syncing…", "bg-warn animate-pulse"];
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span className={cn("size-2 rounded-full", tone)} aria-hidden="true" />
      {label}
    </span>
  );
}

function preview(message: Message | undefined, selfId?: string): string {
  if (!message) return "";
  const who = message.senderId === selfId ? "You: " : "";
  if (message.type === "image") return `${who}Photo`;
  if (message.type === "file") return `${who}${message.fileName || "Attachment"}`;
  return `${who}${message.content}`;
}

function shortTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function ConversationRow({ room, active }: { room: Room; active: boolean }) {
  const currentUser = useMatrixStore((state) => state.currentUser);
  const users = useMatrixStore((state) => state.users);
  const last = useMatrixStore((state) => state.messages[room.id]?.at(-1));
  const typing = useMatrixStore((state) => state.typingUsers[room.id]?.some((id) => id !== state.currentUser?.id));
  const name = roomName(room, users, currentUser?.id);
  const unread = room.unreadCount ?? 0;
  return (
    <li>
      <Link
        href={roomHref(room)}
        aria-current={active ? "page" : undefined}
        className={cn("flex items-center gap-3 rounded-2xl p-2.5 transition-colors", active ? "bg-foreground text-background" : "hover:bg-muted")}
      >
        <Avatar name={name} shape={room.type === "dm" ? "person" : "room"} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate text-[15px]", unread ? "font-bold" : "font-semibold")}>{name}</span>
            {last && <span className="shrink-0 text-xs opacity-60">{shortTime(last.timestamp)}</span>}
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className={cn("truncate text-[13px]", unread ? "font-medium" : "opacity-65")}>
              {typing ? "Typing…" : preview(last, currentUser?.id) || (room.type === "dm" ? "Direct message" : "Room")}
            </span>
            {unread > 0 && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-signal px-1.5 text-[11px] font-bold text-signal-foreground">
                {unread > 99 ? "99+" : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Invitations() {
  const router = useRouter();
  const invites = useMatrixStore((state) => state.invitedRooms);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");

  const act = async (roomId: string, accept: boolean) => {
    if (busy) return;
    setBusy(roomId);
    setError("");
    try {
      if (accept) {
        const joined = await matrixService.acceptInvitation(roomId);
        useMatrixStore.getState().setActiveRoomId(joined.id);
        router.push(roomHref(joined));
      } else {
        await matrixService.declineInvitation(roomId);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not answer this invitation.");
    } finally {
      setBusy(null);
    }
  };

  if (!invites.length && !error) return null;
  return (
    <section aria-labelledby="invites-heading" className="mb-4">
      <h2 id="invites-heading" className="px-2.5 pb-2 text-sm font-semibold">Invitations ({invites.length})</h2>
      {error && <p role="alert" className="px-2.5 pb-2 text-xs text-destructive">{error}</p>}
      <ul className="space-y-2">
        {invites.map((invite) => (
          <li key={invite.roomId} className="rounded-2xl border border-signal/40 bg-signal-soft p-3">
            <p className="truncate text-sm font-semibold" title={invite.name}>{invite.name}</p>
            <p className="truncate text-xs text-muted-foreground" title={invite.inviter || invite.roomId}>{invite.inviter ? `From ${invite.inviter}` : invite.roomId}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button type="button" disabled={Boolean(busy)} onClick={() => void act(invite.roomId, true)} className="flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-foreground text-xs font-semibold text-background disabled:opacity-50">
                {busy === invite.roomId ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Accept
              </button>
              <button type="button" disabled={Boolean(busy)} onClick={() => void act(invite.roomId, false)} className="min-h-9 rounded-full border border-input text-xs font-semibold disabled:opacity-50">Decline</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Sidebar({ className }: { className?: string }) {
  const pathname = usePathname();
  const { openNewMessage, openNewRoom } = React.useContext(ShellContext);
  const rooms = useMatrixStore((state) => state.rooms);
  const users = useMatrixStore((state) => state.users);
  const selfId = useMatrixStore((state) => state.currentUser?.id);
  const sync = useMatrixStore((state) => state.syncStatus);
  const [query, setQuery] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activeId = (() => {
    const match = pathname.match(/^\/dashboard\/(?:dm|c)\/(.+)$/);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  })();

  const needle = query.trim().toLowerCase();
  const matching = rooms.filter((room) => roomName(room, users, selfId).toLowerCase().includes(needle));
  const seenPeers = new Set<string>();
  const people = matching.filter((room) => {
    if (room.type !== "dm") return false;
    const key = (room.directUserId || room.id).toLowerCase();
    if (seenPeers.has(key)) return false;
    seenPeers.add(key);
    return true;
  });
  const channels = matching.filter((room) => room.type === "channel");
  const loading = rooms.length === 0 && (sync === "initializing" || sync === "idle");

  const section = (title: string, list: Room[], empty: string, action: () => void, actionLabel: string) => (
    <section aria-label={title} className="mb-4">
      <div className="flex items-center justify-between pl-2.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <button type="button" className="icon-btn size-9" onClick={action} aria-label={actionLabel} title={actionLabel}>
          <Plus className="size-4" />
        </button>
      </div>
      {list.length === 0 ? (
        !needle && <p className="px-2.5 py-1 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-0.5">
          {list.map((room) => (
            <ConversationRow key={room.id} room={room} active={room.id === activeId} />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <aside aria-label="Conversations" className={cn("flex h-full min-h-0 flex-col border-r bg-surface", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link href="/dashboard" className="rounded-lg">
          <VigilantLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <SyncStatus />
          <button type="button" className="icon-btn" onClick={() => openNewMessage()} aria-label="New message" title="New message">
            <SquarePen className="size-4.5" />
          </button>
        </div>
      </div>

      <div className="relative px-3 pb-3">
        <Search className="pointer-events-none absolute left-6 top-3 size-4 text-muted-foreground" aria-hidden="true" />
        <input ref={searchRef} type="text" role="searchbox" aria-label="Filter conversations" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} className="field rounded-full! pl-10! pr-16!" />
        {query ? (
          <button type="button" className="icon-btn absolute right-4 top-0.5" onClick={() => setQuery("")} aria-label="Clear filter">
            <X className="size-4" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-6 top-3 hidden text-xs text-muted-foreground lg:block">Ctrl K</kbd>
        )}
      </div>

      <div className="scroller min-h-0 flex-1 overflow-y-auto px-2 pt-1">
        <Invitations />
        {loading ? (
          <div role="status" aria-label="Loading conversations" className="space-y-2 p-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-15" />
            ))}
          </div>
        ) : needle && matching.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm">
            <p className="font-semibold">No conversations match “{query.trim()}”.</p>
            <button type="button" className="pill pill-line mt-4" onClick={() => openNewMessage(query.trim())}>Search the directory</button>
          </div>
        ) : (
          <>
            {section("People", people, "No direct messages yet.", () => openNewMessage(), "Start a direct message")}
            {section("Rooms", channels, "No rooms yet.", openNewRoom, "Create or join a room")}
          </>
        )}
      </div>

      <AccountMenu />
    </aside>
  );
}
