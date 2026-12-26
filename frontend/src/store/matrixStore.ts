import { create } from "zustand";
import type { MatrixInvitedRoom, MatrixMessage, MatrixPresence, MatrixRoom, MatrixSyncError, MatrixSyncStatus, MatrixUser } from "../types/matrix";
import { mergeUniqueMessages, sortMessages } from "../services/matrixPayload.mjs";

export type User = MatrixUser;
export type Room = MatrixRoom;
export type InvitedRoom = MatrixInvitedRoom;
export type Message = MatrixMessage;

interface MatrixState {
  currentUser: User | null;
  rooms: Room[];
  invitedRooms: InvitedRoom[];
  messages: Record<string, Message[]>; // roomId -> messages
  hasMoreMessages: Record<string, boolean>; // roomId -> boolean
  typingUsers: Record<string, string[]>; // roomId -> array of userIds typing
  activeRoomId: string | null;
  users: User[]; // User directory for search/DMs
  isConnecting: boolean;
  syncStatus: MatrixSyncStatus;
  connectionError: MatrixSyncError | null;
  connectionMode: "connecting" | "authenticated" | "disconnected" | "error";

  // Actions
  setCurrentUser: (user: User | null) => void;
  setRooms: (rooms: Room[]) => void;
  setInvitedRooms: (invitedRooms: InvitedRoom[]) => void;
  removeInvitedRoom: (roomId: string) => void;
  addRoom: (room: Room) => void;
  leaveRoom: (roomId: string) => void;
  setActiveRoomId: (roomId: string | null) => void;
  addMessage: (roomId: string, message: Message) => void;
  prependMessages: (roomId: string, messages: Message[]) => void;
  setMessages: (roomId: string, messages: Message[]) => void;
  setHasMoreMessages: (roomId: string, hasMore: boolean) => void;
  setTypingUsers: (roomId: string, userIds: string[]) => void;
  setUsers: (users: User[]) => void;
  updateUserPresence: (userId: string, presence: MatrixPresence, status?: User["status"], statusMessage?: string) => void;
  setConnecting: (isConnecting: boolean) => void;
  setSyncStatus: (status: MatrixSyncStatus) => void;
  setConnectionError: (error: MatrixSyncError | null) => void;
  setConnectionMode: (mode: "connecting" | "authenticated" | "disconnected" | "error") => void;
  reset: () => void;
}

export const useMatrixStore = create<MatrixState>((set) => ({
  currentUser: null,
  rooms: [],
  invitedRooms: [],
  messages: {},
  hasMoreMessages: {},
  typingUsers: {},
  activeRoomId: null,
  users: [],
  isConnecting: false,
  syncStatus: "idle",
  connectionError: null,
  connectionMode: "disconnected",

  setCurrentUser: (user) => set({ currentUser: user }),
  setInvitedRooms: (invitedRooms) => set({ invitedRooms }),
  removeInvitedRoom: (roomId) => set((state) => ({
    invitedRooms: state.invitedRooms.filter((r) => r.roomId !== roomId),
  })),
  setRooms: (rooms) => set((state) => {
    // The homeserver room list carries no unread counter or peer hints, so a
    // periodic refresh must not erase what this session already knows.
    const previous = new Map(state.rooms.map((room) => [room.id, room]));
    // Deduplicate channels: keep first occurrence of each room ID
    const seen = new Set<string>();
    // Deduplicate DMs: keep first occurrence for each sorted member fingerprint
    const dmSeen = new Set<string>();
    const deduped: Room[] = [];

    for (const room of rooms) {
      if (seen.has(room.id)) continue;
      seen.add(room.id);

      if (room.type === "dm") {
        // Fingerprint = sorted lowercase members joined — identifies unique conversations
        const fingerprint = (room.directUserId ? [room.directUserId] : room.members)
          .map((m) => m.toLowerCase())
          .sort()
          .join("|");
        if (fingerprint && dmSeen.has(fingerprint)) continue;
        if (fingerprint) dmSeen.add(fingerprint);
      }

      const known = previous.get(room.id);
      // An accepted direct invitation is not always listed as direct by the
      // bridge yet; keep it under People for the rest of the session.
      deduped.push(
        !known
          ? room
          : known.type === "dm" && room.type !== "dm"
            ? { ...known, unreadCount: room.unreadCount ?? known.unreadCount }
            : { ...room, unreadCount: room.unreadCount ?? known.unreadCount },
      );
    }

    return { rooms: deduped };
  }),
  addRoom: (room) => set((state) => {
    // Prevent duplicates by ID
    if (state.rooms.some((r) => r.id === room.id)) return {};

    // For DMs: also prevent creating a second room for the same pair of users
    if (room.type === "dm" && room.members.length > 0) {
      const incomingMembers = new Set(room.members.map((m) => m.toLowerCase()));
      const duplicateDM = state.rooms.find((r) => {
        if (r.type !== "dm" || r.members.length === 0) return false;
        const existingMembers = new Set(r.members.map((m) => m.toLowerCase()));
        // If every member in the new room is already in an existing room, it's a duplicate
        let overlap = 0;
        incomingMembers.forEach((m) => { if (existingMembers.has(m)) overlap++; });
        return overlap >= Math.min(incomingMembers.size, existingMembers.size) && overlap >= 1;
      });
      if (duplicateDM) return {};
    }

    return { rooms: [room, ...state.rooms] };
  }),
  leaveRoom: (roomId) => set((state) => ({
    rooms: state.rooms.filter((r) => r.id !== roomId),
    activeRoomId: state.activeRoomId === roomId ? null : state.activeRoomId,
  })),
  setActiveRoomId: (roomId) => set((state) => {
    // Clear only counts accumulated from real events received in this session.
    const updatedRooms = state.rooms.map((room) =>
      room.id === roomId && room.unreadCount !== undefined ? { ...room, unreadCount: 0 } : room
    );
    return { activeRoomId: roomId, rooms: updatedRooms };
  }),
  addMessage: (roomId, message) => set((state) => {
    const roomMessages = state.messages[roomId] || [];
    // Message IDs are stable IDs derived at the service boundary from the real
    // Matrix event ID when available, with a payload fingerprint fallback.
    // Do not collapse separate messages merely because their displayed text and
    // timestamp happen to match.
    if (roomMessages.some((m) => m.id === message.id)) {
      return {};
    }

    const updatedMessages = mergeUniqueMessages(roomMessages, [message]);

    // Update room unread count if the room is not active
    const updatedRooms = state.rooms.map((room) => {
      if (room.id === roomId && state.activeRoomId !== roomId && message.senderId !== state.currentUser?.id) {
        return { ...room, unreadCount: (room.unreadCount ?? 0) + 1 };
      }
      return room;
    });

    return {
      messages: {
        ...state.messages,
        [roomId]: updatedMessages,
      },
      rooms: updatedRooms,
    };
  }),
  prependMessages: (roomId, newOlderMessages) => set((state) => {
    const current = state.messages[roomId] || [];
    const merged = mergeUniqueMessages(current, newOlderMessages);
    if (merged.length === current.length) return {};
    return {
      messages: {
        ...state.messages,
        [roomId]: merged,
      },
    };
  }),
  setMessages: (roomId, messages) => set((state) => ({
    messages: {
      ...state.messages,
      [roomId]: sortMessages(messages),
    },
  })),
  setHasMoreMessages: (roomId, hasMore) => set((state) => ({
    hasMoreMessages: {
      ...state.hasMoreMessages,
      [roomId]: hasMore,
    },
  })),
  setTypingUsers: (roomId, userIds) => set((state) => ({
    typingUsers: {
      ...state.typingUsers,
      [roomId]: userIds,
    },
  })),
  setUsers: (users) => set({ users }),
  updateUserPresence: (userId, presence, status, statusMessage) => set((state) => {
    const update = (user: User): User => ({ ...user, presence, status, statusMessage });
    return {
      currentUser: state.currentUser?.id === userId ? update(state.currentUser) : state.currentUser,
    };
  }),
  setConnecting: (isConnecting) => set({ isConnecting }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
  setConnectionError: (connectionError) => set({ connectionError }),
  setConnectionMode: (connectionMode) => set({ connectionMode }),
  reset: () => set({
    currentUser: null,
    rooms: [],
    invitedRooms: [],
    messages: {},
    hasMoreMessages: {},
    typingUsers: {},
    activeRoomId: null,
    users: [],
    isConnecting: false,
    syncStatus: "idle",
    connectionError: null,
    connectionMode: "disconnected",
  }),
}));
