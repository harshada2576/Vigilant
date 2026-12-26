"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowDown, ArrowLeft, ArrowUp, FileText, Info, Loader2, Lock, LockOpen, Paperclip, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMatrixStore } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { Avatar } from "@/components/ui/avatar";
import { useOnline } from "@/lib/useOnline";
import { inferSafeFileMime, isMatrixEventId, safeMediaMime } from "@/services/matrixPayload.mjs";
import { DetailsPanel, ENCRYPTION_COPY, type Encryption } from "./DetailsPanel";
import { localpart, peerId, roomName } from "./rooms";

interface ChatWindowProps {
  roomId: string;
}

const EMPTY_MESSAGES: ReturnType<typeof useMatrixStore.getState>["messages"][string] = [];
const EMPTY_TYPING_USERS: string[] = [];
const TYPING_STOP_DELAY_MS = 4000;
const TYPING_REFRESH_INTERVAL_MS = 10000;
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const ACCEPTED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
  ".txt",
  ".csv",
  ".md",
  ".json",
  ".rtf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".zip",
  ".gz",
  ".tar",
].join(",");

interface PendingAttachment {
  file: File;
  name: string;
  isImage: boolean;
  previewUrl?: string;
  mimeType: string;
}

function formatDateDivider(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isToday) return "Today";
  if (isYesterday) return "Yesterday";

  const sameYear = date.getFullYear() === now.getFullYear();
  if (sameYear) {
    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ChatWindow({ roomId }: ChatWindowProps) {
  const currentUser = useMatrixStore((state) => state.currentUser);
  const rooms = useMatrixStore((state) => state.rooms);
  const allMessages = useMatrixStore((state) => state.messages);
  const users = useMatrixStore((state) => state.users);
  const syncStatus = useMatrixStore((state) => state.syncStatus);
  const roomTypingUsers = useMatrixStore((state) => state.typingUsers[roomId] ?? EMPTY_TYPING_USERS);

  // States
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const text = drafts[roomId] || "";
  const setText = (value: string) => setDrafts((current) => ({ ...current, [roomId]: value }));
  const [isSending, setIsSending] = React.useState(false);
  const [sendAcceptedRooms, setSendAcceptedRooms] = React.useState<Record<string, boolean>>({});
  const [loadingMoreRoomId, setLoadingMoreRoomId] = React.useState<string | null>(null);
  const [sendFailure, setSendFailure] = React.useState<{ roomId: string; message: string } | null>(null);
  const [historyFailure, setHistoryFailure] = React.useState<{
    roomId: string;
    message: string;
  } | null>(null);
  const [historyStatus, setHistoryStatus] = React.useState<{
    roomId: string;
    status: "loading" | "loaded" | "error";
  } | null>(null);
  const [pendingFiles, setPendingFiles] = React.useState<Record<string, PendingAttachment | undefined>>({});
  const pendingFile = pendingFiles[roomId] || null;
  const setPendingFile = (file: PendingAttachment | null) => setPendingFiles((current) => ({ ...current, [roomId]: file || undefined }));
  const sendError = sendFailure?.roomId === roomId ? sendFailure.message : "";
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const [showJump, setShowJump] = React.useState(false);
  const [encryptionState, setEncryptionState] = React.useState<{ roomId: string; value: Encryption } | null>(null);
  const [sendingRoomId, setSendingRoomId] = React.useState<string | null>(null);
  const online = useOnline();

  // Refs
  const contentRef = React.useRef<HTMLDivElement>(null);
  const atBottomRef = React.useRef(true);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const lastMessageIdRef = React.useRef<string | null>(null);
  const lastReadEventIdRef = React.useRef<Record<string, string>>({});
  const isSendingRef = React.useRef(false);
  const isLoadingMoreRef = React.useRef(false);
  const currentRoomIdRef = React.useRef(roomId);
  const mountedRef = React.useRef(false);
  const typingActiveRef = React.useRef(false);
  const typingStopTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentAtRef = React.useRef(0);
  const objectUrlsRef = React.useRef<Set<string>>(new Set());

  const revokePreviewUrl = React.useCallback((url?: string) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(url);
  }, []);

  const stopTyping = React.useCallback((targetRoomId: string) => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      lastTypingSentAtRef.current = 0;
      void matrixService.sendTypingNotice(targetRoomId, false).catch(() => {});
    }
  }, []);

  const notifyTyping = React.useCallback((targetRoomId: string, hasContent: boolean) => {
    if (!hasContent) {
      stopTyping(targetRoomId);
      return;
    }
    const now = Date.now();
    if (!typingActiveRef.current || now - lastTypingSentAtRef.current >= TYPING_REFRESH_INTERVAL_MS) {
      typingActiveRef.current = true;
      lastTypingSentAtRef.current = now;
      void matrixService.sendTypingNotice(targetRoomId, true).catch(() => {});
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(() => {
      stopTyping(targetRoomId);
    }, TYPING_STOP_DELAY_MS);
  }, [stopTyping]);

  // Find active room metadata
  const room = rooms.find((r) => r.id === roomId);
  const messages = allMessages[roomId] ?? EMPTY_MESSAGES;
  const historyError = historyFailure?.roomId === roomId ? historyFailure.message : "";
  const currentHistoryStatus = historyStatus?.roomId === roomId ? historyStatus.status : "loading";
  const isLoadingMore = loadingMoreRoomId === roomId;
  const hasMore = useMatrixStore((state) => state.hasMoreMessages[roomId] ?? true);

  React.useEffect(() => {
    const previousRoomId = currentRoomIdRef.current;
    if (previousRoomId && previousRoomId !== roomId) {
      stopTyping(previousRoomId);
    }
    currentRoomIdRef.current = roomId;
  }, [roomId, stopTyping]);

  React.useEffect(() => {
    mountedRef.current = true;
    const urls = objectUrlsRef.current;
    return () => {
      mountedRef.current = false;
      stopTyping(currentRoomIdRef.current);
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, [stopTyping]);

  // Load the latest 20 messages once per opening, after sync is connected. The
  // bridge keeps a paging cursor, so fetching before then and again afterwards
  // can leave holes in the history (seen in encrypted rooms after a reload).
  const roomKnown = Boolean(room);
  const synced = syncStatus === "connected";
  const historyRequestedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!roomKnown || !synced || historyRequestedRef.current === roomId) return;
    historyRequestedRef.current = roomId;
    // A result for a room that is no longer on screen is ignored.
    const current = () => historyRequestedRef.current === roomId;
    matrixService.getRoomHistory(roomId, 20).then(() => {
      if (!current()) return;
      setHistoryFailure(null);
      setHistoryStatus({ roomId, status: "loaded" });
    }).catch((error: unknown) => {
      if (!current()) return;
      setHistoryFailure({
        roomId,
        message: error instanceof Error ? error.message : "Could not load room history.",
      });
      setHistoryStatus({ roomId, status: "error" });
    });
  }, [roomId, roomKnown, synced]);

  // Counts messages in this room as read while it is on screen.
  React.useEffect(() => {
    if (!roomKnown) return;
    useMatrixStore.getState().setActiveRoomId(roomId);
    return () => useMatrixStore.getState().setActiveRoomId(null);
  }, [roomId, roomKnown]);

  // Encryption can be switched on but never off, so stop asking once it is on.
  const encryption: Encryption = encryptionState?.roomId === roomId ? encryptionState.value : "checking";
  const isEncrypted = encryption === "encrypted";
  const messageCount = messages.length;
  React.useEffect(() => {
    if (!roomKnown || isEncrypted) return;
    let active = true;
    matrixService.getRoomEncryption(roomId).then((value) => {
      // A failed lookup (e.g. while offline) must not overwrite a known answer.
      if (active) setEncryptionState((previous) => value === "unknown" && previous?.roomId === roomId ? previous : { roomId, value });
    });
    return () => { active = false; };
  }, [roomId, roomKnown, isEncrypted, messageCount, synced]);

  // Auto-resize textarea to fit content (up to ~6 lines)
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text, roomId]);

  // Handle scroll-up to load older messages (20 at a time)
  const loadEarlier = async () => {
    const container = scrollContainerRef.current;
    if (!container || isLoadingMore || isLoadingMoreRef.current || !hasMore || currentHistoryStatus !== "loaded") return;

      isLoadingMoreRef.current = true;
      setLoadingMoreRoomId(roomId);
      const prevScrollHeight = container.scrollHeight;
      const prevScrollTop = container.scrollTop;

      try {
        await matrixService.loadMoreHistory(roomId, 20);
        if (mountedRef.current && currentRoomIdRef.current === roomId) setHistoryFailure(null);
      } catch (error) {
        if (mountedRef.current && currentRoomIdRef.current === roomId) {
          setHistoryFailure({
            roomId,
            message: error instanceof Error ? error.message : "Could not load older messages.",
          });
        }
      }

      requestAnimationFrame(() => {
        if (scrollContainerRef.current && currentRoomIdRef.current === roomId) {
          const newScrollHeight = scrollContainerRef.current.scrollHeight;
          const deltaHeight = newScrollHeight - prevScrollHeight;
          scrollContainerRef.current.scrollTop = prevScrollTop + deltaHeight;
        }
        if (mountedRef.current) {
          setLoadingMoreRoomId((activeRoomId) => activeRoomId === roomId ? null : activeRoomId);
        }
        isLoadingMoreRef.current = false;
      });
  };

  const scrollToBottom = (behavior: ScrollBehavior = "auto") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    atBottomRef.current = true;
    container.scrollTo({ top: container.scrollHeight, behavior });
  };

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
    atBottomRef.current = distance < 80;
    setShowJump(distance > 240);
    if (container.scrollTop < 60) void loadEarlier();
  };

  // Stay pinned to the newest message when images finish loading or the
  // on-screen keyboard changes the viewport.
  React.useEffect(() => {
    const container = scrollContainerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;
    const observer = new ResizeObserver(() => {
      if (atBottomRef.current) container.scrollTop = container.scrollHeight;
    });
    observer.observe(container);
    observer.observe(content);
    return () => observer.disconnect();
  }, [roomId, roomKnown]);

  React.useEffect(() => {
    atBottomRef.current = true;
  }, [roomId]);

  // Auto-scroll to bottom only when a new message is appended or room is loaded
  // Also send read receipt when the bridge provides a genuine Matrix event ID
  React.useEffect(() => {
    const currentLastMessage = messages[messages.length - 1];
    const currentLastId = currentLastMessage ? currentLastMessage.id : null;

    if (currentLastId !== lastMessageIdRef.current) {
      lastMessageIdRef.current = currentLastId;
      // Never pull someone away from older messages for an incoming one.
      const container = scrollContainerRef.current;
      if (container && (atBottomRef.current || currentLastMessage?.senderId === currentUser?.id)) {
        atBottomRef.current = true;
        container.scrollTop = container.scrollHeight;
      }
    }

    const latestEventId = currentLastMessage?.eventId;
    if (
      latestEventId &&
      isMatrixEventId(latestEventId) &&
      currentLastMessage.senderId !== currentUser?.id &&
      lastReadEventIdRef.current[roomId] !== latestEventId
    ) {
      lastReadEventIdRef.current[roomId] = latestEventId;
      void matrixService.markAsRead(roomId, latestEventId).catch(() => {});
    }
  }, [messages, roomId, currentUser?.id]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!text.trim() && !pendingFile) || !room || !online) return;
    if (isSendingRef.current) return;

    isSendingRef.current = true;
    setIsSending(true);
    setSendingRoomId(roomId);
    atBottomRef.current = true;
    setSendFailure(null);
    setSendAcceptedRooms((current) => ({ ...current, [roomId]: false }));
    try {
      stopTyping(roomId);
      if (pendingFile) {
        const buffer = await pendingFile.file.arrayBuffer();
        const fileData = new Uint8Array(buffer);

        await matrixService.sendMessage(
          roomId,
          text.trim() || (pendingFile.isImage ? "" : pendingFile.name),
          pendingFile.isImage ? "image" : "file",
          pendingFile.name,
          pendingFile.previewUrl,
          fileData,
          pendingFile.mimeType
        );
        revokePreviewUrl(pendingFile.previewUrl);
        setPendingFile(null);
        setText("");
      } else {
        await matrixService.sendMessage(roomId, text.trim(), "text");
        setText("");
      }
      if (mountedRef.current) setSendAcceptedRooms((current) => ({ ...current, [roomId]: true }));
    } catch (error) {
      if (mountedRef.current) setSendFailure({
        roomId,
        message: error instanceof Error ? error.message : "Message could not be sent.",
      });
    } finally {
      isSendingRef.current = false;
      if (mountedRef.current) {
        setIsSending(false);
        textareaRef.current?.focus();
      }
    }
  };

  // Enter sends; Shift+Enter inserts newline
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // On touch keyboards Enter inserts a line; the send button sends.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attach(file);
    e.target.value = "";
  };

  const attach = (file: File) => {
    if (!room || isSending) return;

    const imageMime = safeMediaMime("image", file.type);
    const fileMime = imageMime ? undefined : inferSafeFileMime(file.name, file.type);

    if (!imageMime && !fileMime) {
      setSendFailure({
        roomId,
        message: "Unsupported or blocked file type. Allowed: images (JPEG, PNG, GIF, WebP, AVIF), PDF, TXT, CSV, MD, JSON, Office docs, and ZIP/TAR/GZIP archives.",
      });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setSendFailure({ roomId, message: "Attachments must be 25 MB or smaller." });
      return;
    }

    setSendFailure(null);
    if (pendingFile?.previewUrl) revokePreviewUrl(pendingFile.previewUrl);

    const isImage = Boolean(imageMime);
    let previewUrl: string | undefined;
    if (isImage) {
      previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);
    }

    setPendingFile({
      file,
      name: file.name,
      isImage,
      previewUrl,
      mimeType: imageMime || fileMime || "application/octet-stream",
    });
  };

  if (!room) {
    const waiting = syncStatus === "initializing" || syncStatus === "idle";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        {waiting ? (
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading this conversation…
          </p>
        ) : (
          <>
            <h1 className="text-2xl font-semibold">Conversation not available</h1>
            <p className="max-w-sm text-muted-foreground">It doesn&apos;t exist, you have left it, or you have not been invited.</p>
          </>
        )}
        <Link href="/dashboard" className="pill pill-line">Back to conversations</Link>
      </div>
    );
  }

  const name = roomName(room, users, currentUser?.id);
  const peer = peerId(room, currentUser?.id);
  const status = room.type === "dm" ? users.find((user) => user.id.toLowerCase() === peer?.toLowerCase())?.status : undefined;

  const retryHistory = () => {
    setHistoryFailure(null);
    setHistoryStatus({ roomId, status: "loading" });
    matrixService.getRoomHistory(roomId, 20).then(() => {
      if (currentRoomIdRef.current === roomId) setHistoryStatus({ roomId, status: "loaded" });
    }).catch((error: unknown) => {
      if (currentRoomIdRef.current === roomId) {
        setHistoryFailure({ roomId, message: error instanceof Error ? error.message : "Could not load room history." });
        setHistoryStatus({ roomId, status: "error" });
      }
    });
  };

  const jumpTo = (messageId: string) => {
    const element = document.getElementById(`m-${messageId}`);
    atBottomRef.current = false;
    element?.scrollIntoView({ block: "center" });
    if (window.matchMedia("(max-width: 1279px)").matches) setDetailsOpen(false);
  };

  const typingNames = roomTypingUsers
    .filter((id) => id.toLowerCase() !== currentUser?.id?.toLowerCase())
    .map((id) => users.find((u) => u.id.toLowerCase() === id.toLowerCase())?.name ?? localpart(id));

  const sendingHere = isSending && sendingRoomId === roomId;
  const lastMessage = messages[messages.length - 1];
  const showSent = !isSending && sendAcceptedRooms[roomId] && lastMessage?.senderId === currentUser?.id;
  const loadingHistory = currentHistoryStatus === "loading" && messages.length === 0;

  return (
    <div className="relative flex min-h-0 flex-1">
      <section
        aria-label={`Conversation with ${name}`}
        className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) attach(file);
        }}
      >
        <header className="flex min-h-16 shrink-0 items-center gap-2 border-b bg-surface px-2 pt-[env(safe-area-inset-top)] sm:px-4">
          <Link href="/dashboard" className="icon-btn md:hidden" aria-label="Back to conversations">
            <ArrowLeft className="size-5" />
          </Link>
          <Avatar name={name} status={status} size="sm" shape={room.type === "dm" ? "person" : "room"} />
          <div className="ml-1 min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold leading-tight tracking-tight">{name}</h1>
            <button type="button" onClick={() => setDetailsOpen(true)} className={cn("flex max-w-full items-center gap-1 text-xs font-medium", isEncrypted ? "text-ok" : "text-muted-foreground")}>
              {isEncrypted ? <Lock className="size-3 shrink-0" aria-hidden="true" /> : <LockOpen className="size-3 shrink-0" aria-hidden="true" />}
              <span className="truncate">{ENCRYPTION_COPY[encryption].label}</span>
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={() => setDetailsOpen((open) => !open)} aria-label="Conversation details" aria-expanded={detailsOpen} title="Details and invitations">
            <Info className="size-5" />
          </button>
        </header>

        <div ref={scrollContainerRef} onScroll={handleScroll} className="scroller min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div ref={contentRef} role="log" aria-live="polite" aria-relevant="additions" className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-end px-4 py-4">
            {loadingHistory ? (
              <div role="status" aria-label="Loading messages" className="space-y-4">
                <div className="skeleton h-12 w-3/5" />
                <div className="skeleton ml-auto h-12 w-2/5" />
                <div className="skeleton h-20 w-1/2" />
                <div className="skeleton ml-auto h-12 w-3/5" />
              </div>
            ) : messages.length === 0 ? (
              <div className="m-auto max-w-sm text-center">
                <h2 className="text-2xl font-semibold">{historyError ? "Messages couldn't load" : "No messages yet"}</h2>
                <p className="mt-2 text-muted-foreground">{historyError || `This is the start of ${room.type === "dm" ? `your conversation with ${name}` : name}.`}</p>
                {historyError && <button type="button" className="pill pill-line mt-4" onClick={retryHistory}>Try again</button>}
              </div>
            ) : (
              <>
                {isLoadingMore ? (
                  <p role="status" className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Loading earlier messages…
                  </p>
                ) : hasMore ? (
                  <button type="button" onClick={() => void loadEarlier()} className="mx-auto py-2 text-xs font-semibold underline underline-offset-4">Load earlier messages</button>
                ) : (
                  <p className="py-2 text-center text-xs text-muted-foreground">Start of the conversation</p>
                )}
                {messages.map((msg, index) => {
                  const previous = messages[index - 1];
                  const dateLabel = formatDateDivider(msg.timestamp);
                  const newDay = !previous || formatDateDivider(previous.timestamp) !== dateLabel;
                  const startsGroup = newDay || previous.senderId !== msg.senderId || msg.timestamp - previous.timestamp > GROUP_WINDOW_MS;
                  return (
                    <React.Fragment key={msg.id}>
                      {newDay && (
                        <p className="mt-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
                          {dateLabel}
                        </p>
                      )}
                      <div id={`m-${msg.id}`} className={index === messages.length - 1 ? "message-in" : undefined}>
                        <ChatBubble
                          senderName={msg.senderName}
                          content={msg.content}
                          timestamp={msg.timestamp}
                          isMe={msg.senderId === currentUser?.id}
                          startsGroup={startsGroup}
                          showSender={room.type === "channel"}
                          type={msg.type}
                          fileName={msg.fileName}
                          fileUrl={msg.fileUrl}
                          mediaSource={msg.mediaSource}
                          mimeType={msg.mimeType}
                        />
                      </div>
                    </React.Fragment>
                  );
                })}
              </>
            )}
            {sendingHere && (
              <p role="status" className="mt-2 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" /> {pendingFile ? "Uploading and sending…" : "Sending…"}
              </p>
            )}
            {showSent && <p role="status" className="mt-1 text-right text-xs text-muted-foreground">Sent</p>}
          </div>
        </div>

        <div className="relative shrink-0">
          {showJump && (
            <button type="button" onClick={() => scrollToBottom("smooth")} className="icon-btn absolute -top-12 right-4 border bg-raised shadow-md" aria-label="Jump to latest message">
              <ArrowDown className="size-4" />
            </button>
          )}
          <div className="mx-auto w-full max-w-3xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
            <p role="status" className="h-5 truncate px-2 text-xs text-muted-foreground">
              {typingNames.length > 0 && `${typingNames.join(", ")} ${typingNames.length === 1 ? "is" : "are"} typing…`}
            </p>
            {sendError && (
              <div role="alert" className="mb-2 rounded-2xl border border-destructive/50 bg-raised p-3 text-sm">
                <p className="flex gap-2 font-semibold text-destructive">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{sendError}</span>
                </p>
                {(text.trim() || pendingFile) && (
                  <p className="mt-1 text-muted-foreground">Delivery was not confirmed. Check the conversation before retrying, as it may have arrived.</p>
                )}
                <div className="mt-2 flex gap-4 font-semibold">
                  {(text.trim() || pendingFile) && (
                    <button type="button" onClick={() => void handleSend()} disabled={isSending || !online} className="underline underline-offset-4 disabled:opacity-50">Try again</button>
                  )}
                  <button type="button" onClick={() => setSendFailure(null)} className="underline underline-offset-4">Dismiss</button>
                </div>
              </div>
            )}
            {historyError && messages.length > 0 && (
              <p role="alert" className="mb-2 flex flex-wrap gap-2 rounded-xl border border-destructive/50 p-3 text-sm text-destructive">
                <span className="min-w-0 flex-1 break-words">{historyError}</span>
                <button type="button" onClick={retryHistory} className="font-semibold underline underline-offset-4">Try again</button>
              </p>
            )}

            <form onSubmit={handleSend} className="rounded-[1.6rem] border border-input bg-raised p-1.5 transition-colors focus-within:border-foreground">
              {pendingFile && (
                <div className="m-1 mb-2 flex items-center gap-3 rounded-2xl bg-muted p-2">
                  {pendingFile.isImage && pendingFile.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pendingFile.previewUrl} alt="" className="size-14 rounded-xl object-cover" />
                  ) : (
                    <span className="flex size-14 items-center justify-center rounded-xl bg-raised">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold">{pendingFile.name}</span>
                    <span className="block text-xs text-muted-foreground">{Math.max(1, Math.round(pendingFile.file.size / 1024)).toLocaleString()} KB · ready to send</span>
                  </span>
                  <button type="button" disabled={isSending} onClick={() => { revokePreviewUrl(pendingFile.previewUrl); setPendingFile(null); }} className="icon-btn" aria-label="Remove attachment">
                    <X className="size-4" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-1">
                <button type="button" onClick={handleAttachClick} disabled={isSending} className="icon-btn" aria-label="Attach a file, up to 25 MB" title="Attach a file (up to 25 MB)">
                  <Paperclip className="size-5" />
                </button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept={ACCEPTED_FILE_TYPES} />
                <textarea
                  ref={textareaRef}
                  rows={1}
                  aria-label={`Message ${name}`}
                  value={text}
                  readOnly={sendingHere}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setText(nextValue);
                    notifyTyping(roomId, nextValue.trim().length > 0);
                  }}
                  onPaste={(e) => {
                    const file = e.clipboardData.files[0];
                    if (file) {
                      e.preventDefault();
                      attach(file);
                    }
                  }}
                  onKeyDown={handleKeyDown}
                  className="scroller max-h-40 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-base leading-6 outline-none focus-visible:outline-none sm:text-[15px]"
                />
                <button type="submit" disabled={(!text.trim() && !pendingFile) || isSending || !online} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity disabled:opacity-25" aria-label="Send message">
                  {sendingHere ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-5" />}
                </button>
              </div>
            </form>
          </div>
        </div>

        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-3xl border-2 border-dashed border-signal bg-background/90 text-lg font-semibold">
            Drop to attach to {name}
          </div>
        )}
      </section>

      {detailsOpen && (
        <DetailsPanel
          key={roomId}
          room={room}
          name={name}
          peer={peer}
          encryption={encryption}
          messages={messages}
          onClose={() => setDetailsOpen(false)}
          onJump={jumpTo}
          onBeforeLeave={() => stopTyping(roomId)}
          className="absolute inset-0 z-20 xl:static xl:w-80 xl:shrink-0 max-xl:sm:left-auto max-xl:sm:w-96 max-xl:sm:shadow-2xl"
        />
      )}
    </div>
  );
}
export default ChatWindow;
