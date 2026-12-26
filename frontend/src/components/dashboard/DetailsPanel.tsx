"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Image as ImageIcon, Lock, LockOpen, LogOut, X } from "lucide-react";
import { useMatrixStore, type Message, type Room } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { PresenceCheck } from "./dialogs";

export type Encryption = "checking" | "encrypted" | "unencrypted" | "unknown";

export const ENCRYPTION_COPY: Record<Encryption, { label: string; detail: string }> = {
  checking: { label: "Checking encryption…", detail: "Asking the homeserver." },
  encrypted: {
    label: "End-to-end encrypted",
    detail: "Encryption is switched on for this conversation. Device verification is not available yet, and messages sent before this device signed in may not appear.",
  },
  unencrypted: {
    label: "Not end-to-end encrypted",
    detail: "Encryption is not switched on for this conversation. Whoever operates the homeserver can read its messages and files.",
  },
  unknown: { label: "Encryption unknown", detail: "The homeserver did not confirm whether this conversation is encrypted. Treat it as unencrypted." },
};

interface Props {
  room: Room;
  name: string;
  peer?: string;
  encryption: Encryption;
  messages: Message[];
  onClose: () => void;
  onJump: (messageId: string) => void;
  onBeforeLeave: () => void;
  className?: string;
}

export function DetailsPanel({ room, name, peer, encryption, messages, onClose, onJump, onBeforeLeave, className }: Props) {
  const router = useRouter();
  const [userId, setUserId] = React.useState("");
  const [invite, setInvite] = React.useState<{ busy?: boolean; error?: string; done?: string }>({});
  const [leave, setLeave] = React.useState<{ confirm?: boolean; busy?: boolean; error?: string }>({});
  const files = messages.filter((message) => message.type !== "text").reverse();
  const identifier = room.type === "dm" && peer ? peer : room.id;

  const inviteMember = async (event: React.FormEvent) => {
    event.preventDefault();
    const target = userId.trim();
    if (invite.busy) return;
    if (!/^@[^:\s]+:.+$/.test(target)) {
      setInvite({ error: "Enter a full Matrix ID such as @name:server.org." });
      return;
    }
    setInvite({ busy: true });
    try {
      await matrixService.inviteUser(room.id, target);
      setInvite({ done: `Invitation sent to ${target}.` });
      setUserId("");
    } catch (error) {
      setInvite({ error: error instanceof Error ? error.message : "Could not invite this user." });
    }
  };

  const leaveRoom = async () => {
    setLeave({ confirm: true, busy: true });
    try {
      onBeforeLeave();
      await matrixService.leaveRoom(room.id);
      useMatrixStore.getState().setActiveRoomId(null);
      router.push("/dashboard");
    } catch (error) {
      setLeave({ confirm: true, error: error instanceof Error ? error.message : "Could not leave." });
    }
  };

  return (
    <aside aria-label="Conversation details" onKeyDown={(e) => e.key === "Escape" && onClose()} className={cn("flex h-full min-h-0 flex-col border-l bg-surface text-sm", className)}>
      <div className="flex h-16 shrink-0 items-center justify-between border-b px-4">
        <h2 className="text-base font-semibold">Details</h2>
        <button type="button" autoFocus className="icon-btn" onClick={onClose} aria-label="Close details">
          <X className="size-4.5" />
        </button>
      </div>
      <div className="scroller min-h-0 flex-1 space-y-7 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col items-center text-center">
          <Avatar name={name} size="xl" shape={room.type === "dm" ? "person" : "room"} />
          <p className="mt-3 max-w-full break-words text-lg font-semibold">{name}</p>
          <div className="flex max-w-full items-center gap-1">
            <code className="truncate text-xs text-muted-foreground" title={identifier}>{identifier}</code>
            <CopyButton value={identifier} label={room.type === "dm" && peer ? "Copy Matrix ID" : "Copy room ID"} />
          </div>
        </div>

        <section>
          <h3 className="flex items-center gap-2 font-semibold">
            {encryption === "encrypted" ? <Lock className="size-4 text-ok" aria-hidden="true" /> : <LockOpen className="size-4 text-warn" aria-hidden="true" />}
            {ENCRYPTION_COPY[encryption].label}
          </h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">{ENCRYPTION_COPY[encryption].detail}</p>
        </section>

        {room.type === "dm" && peer && <PresenceCheck key={peer} userId={peer} />}

        <section>
          <h3 className="font-semibold">{room.type === "dm" ? "Shared files" : "Files in this room"}</h3>
          {files.length === 0 ? (
            <p className="mt-2 text-muted-foreground">No files in the messages loaded so far.</p>
          ) : (
            <ul className="mt-2 space-y-0.5">
              {files.map((file) => (
                <li key={file.id}>
                  <button type="button" onClick={() => onJump(file.id)} className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-muted">
                    {file.type === "image" ? <ImageIcon className="size-4 shrink-0" aria-hidden="true" /> : <FileText className="size-4 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{file.fileName || "Attachment"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <form onSubmit={inviteMember} className="space-y-2.5">
            <label htmlFor="invite-matrix-user" className="block font-semibold">Invite someone</label>
            <input id="invite-matrix-user" className="field" autoCapitalize="none" spellCheck={false} value={userId} disabled={invite.busy} onChange={(e) => { setUserId(e.target.value); setInvite({}); }} />
            {invite.error && <p role="alert" className="text-destructive">{invite.error}</p>}
            {invite.done && <p role="status" className="text-ok">{invite.done}</p>}
            <button type="submit" className="pill pill-ink w-full disabled:opacity-40" disabled={invite.busy || !userId.trim()}>{invite.busy ? "Inviting…" : "Send invitation"}</button>
          </form>
          <p className="mt-2 text-muted-foreground">A member list is not available in this version.</p>
        </section>

        <section className="border-t pt-5">
          {leave.error && <p role="alert" className="mb-2 text-destructive">{leave.error}</p>}
          {leave.confirm ? (
            <div className="space-y-3">
              <p>Leave {name}? You may need a new invitation to return.</p>
              <div className="flex gap-2">
                <button type="button" className="pill pill-line flex-1" onClick={() => setLeave({})}>Cancel</button>
                <button type="button" className="pill flex-1 bg-destructive text-background" disabled={leave.busy} onClick={() => void leaveRoom()}>{leave.busy ? "Leaving…" : "Leave"}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="pill pill-line w-full text-destructive" onClick={() => setLeave({ confirm: true })}>
              <LogOut className="size-4" aria-hidden="true" /> Leave {room.type === "dm" ? "conversation" : "room"}
            </button>
          )}
        </section>
      </div>
    </aside>
  );
}
