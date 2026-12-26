import type { Room, User } from "@/store/matrixStore";

export function localpart(userId: string): string {
  return userId.startsWith("@") ? userId.slice(1).split(":")[0] : userId;
}

export function roomHref(room: Pick<Room, "id" | "type">): string {
  return `/dashboard/${room.type === "dm" ? "dm" : "c"}/${encodeURIComponent(room.id)}`;
}

export function peerId(room: Room, selfId?: string): string | undefined {
  return room.directUserId || room.members.find((member) => member.toLowerCase() !== selfId?.toLowerCase());
}

export function roomName(room: Room, users: User[], selfId?: string): string {
  if (room.type !== "dm") return room.name;
  const target = peerId(room, selfId);
  const known = target && users.find((user) => user.id.toLowerCase() === target.toLowerCase());
  if (known) return known.name;
  if (room.name !== room.id) return room.name;
  return target?.startsWith("@") ? localpart(target) : room.name;
}
