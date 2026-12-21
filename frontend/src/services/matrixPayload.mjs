const MESSAGE_TYPES = new Set(["text", "image", "file"]);
const PRESENCE_VALUES = new Set(["online", "unavailable", "offline"]);
const IMAGE_MIME_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const SAFE_FILE_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/rtf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "application/gzip",
  "application/x-tar",
  "application/octet-stream",
]);

const BLOCKED_EXTENSIONS = new Set([
  ".html", ".htm", ".xhtml", ".svg", ".svgz", ".js", ".mjs", ".cjs",
  ".exe", ".msi", ".bat", ".cmd", ".com", ".scr", ".ps1", ".vbs", ".sh", ".dll",
]);

const EXTENSION_MIME_MAP = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".log": "text/plain",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".json": "application/json",
  ".rtf": "application/rtf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".tar": "application/x-tar",
};

const FILE_TYPE_LABELS = {
  "application/pdf": "PDF Document",
  "text/plain": "Text File",
  "text/csv": "CSV Spreadsheet",
  "text/markdown": "Markdown Document",
  "application/json": "JSON File",
  "application/rtf": "RTF Document",
  "application/msword": "Word Document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word Document",
  "application/vnd.ms-excel": "Excel Spreadsheet",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel Spreadsheet",
  "application/vnd.ms-powerpoint": "PowerPoint Presentation",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint Presentation",
  "application/zip": "ZIP Archive",
  "application/x-zip-compressed": "ZIP Archive",
  "application/gzip": "GZIP Archive",
  "application/x-tar": "TAR Archive",
  "application/octet-stream": "File Attachment",
};

const ZIP_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(raw, label) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${label} was not valid JSON.`);
  }
}

function fileExtension(fileName) {
  if (typeof fileName !== "string") return "";
  const idx = fileName.lastIndexOf(".");
  if (idx < 0 || idx === fileName.length - 1) return "";
  return fileName.slice(idx).toLowerCase();
}

export function isMatrixUserId(value) {
  return typeof value === "string" && /^@[^:\s]+:.+$/.test(value) && !/[\r\n]/.test(value);
}

export function isMatrixRoomId(value) {
  return typeof value === "string" && /^![^:\s]+(?::[^\s]+)?$/.test(value) && !/[\r\n]/.test(value);
}

export function isMatrixEventId(value) {
  return typeof value === "string" && /^\$[^\s]+$/.test(value) && !/[\r\n]/.test(value);
}

export function safeHttpUrl(value) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeDirectoryResponse(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    throw new Error("Matrix user directory returned an invalid response.");
  }

  return payload.results.flatMap((entry) => {
    if (!isRecord(entry) || !isMatrixUserId(entry.user_id)) return [];
    const userId = entry.user_id;
    const localpart = userId.slice(1, userId.indexOf(":"));
    const displayName = typeof entry.display_name === "string" && entry.display_name.trim()
      ? entry.display_name.trim()
      : localpart;
    return [{
      id: userId,
      name: displayName,
      avatarUrl: safeHttpUrl(entry.avatar_url),
    }];
  });
}

export function normalizePresenceResponse(payload) {
  if (!isRecord(payload)) {
    throw new Error("Matrix presence returned an invalid response.");
  }
  const presence = PRESENCE_VALUES.has(payload.presence) ? payload.presence : "unknown";
  const statusMessage = typeof payload.status_msg === "string" && payload.status_msg.trim()
    ? payload.status_msg.trim()
    : undefined;
  return { presence, statusMessage };
}

export function displayStatusForPresence(presence, statusMessage) {
  if (presence === "online" || presence === "offline") return presence;
  if (presence === "unavailable") {
    return statusMessage?.trim().toLowerCase() === "do not disturb" ? "busy" : "away";
  }
  return undefined;
}

function normalizeMessage(payload, roomId) {
  if (!isRecord(payload)) throw new Error("Matrix history contained an invalid message.");
  if (!isMatrixRoomId(payload.room_id) || payload.room_id !== roomId) {
    throw new Error("Matrix history contained a message for an unexpected room.");
  }
  if (!isMatrixUserId(payload.sender) || typeof payload.body !== "string") {
    throw new Error("Matrix history contained an invalid sender or message body.");
  }
  if (!Number.isSafeInteger(payload.timestamp) || payload.timestamp < 0) {
    throw new Error("Matrix history contained an invalid message timestamp.");
  }
  if (!MESSAGE_TYPES.has(payload.message_type)) return undefined;
  if (payload.media_source !== undefined && payload.media_source !== null && typeof payload.media_source !== "string") {
    throw new Error("Matrix history contained an invalid media source.");
  }
  if (payload.mime_type !== undefined && payload.mime_type !== null && typeof payload.mime_type !== "string") {
    throw new Error("Matrix history contained an invalid media type.");
  }
  const eventId = isMatrixEventId(payload.event_id) ? payload.event_id : undefined;
  return {
    eventId,
    roomId: payload.room_id,
    senderId: payload.sender,
    body: payload.body,
    timestamp: payload.timestamp,
    type: payload.message_type,
    mediaSource: payload.media_source || undefined,
    mimeType: payload.mime_type || undefined,
  };
}

export function normalizeMessageEvent(payload) {
  if (!isRecord(payload)) throw new Error("Matrix sync returned an invalid message event.");
  if (!isMatrixRoomId(payload.room_id)) throw new Error("Matrix sync returned an invalid room ID.");
  return normalizeMessage(payload, payload.room_id);
}

export function parseHistoryResponse(raw, roomId) {
  const payload = parseJson(raw, "Matrix room history");
  if (!isMatrixRoomId(roomId) || !isRecord(payload) || !Array.isArray(payload.messages) || typeof payload.has_more !== "boolean") {
    throw new Error("Matrix room history returned an invalid response.");
  }
  const messages = payload.messages.flatMap((message) => {
    const normalized = normalizeMessage(message, roomId);
    return normalized ? [normalized] : [];
  });
  return { messages, hasMore: payload.has_more };
}

export function parseJoinedRooms(raw) {
  const payload = parseJson(raw, "Matrix joined rooms");
  if (!Array.isArray(payload)) throw new Error("Matrix joined rooms returned an invalid response.");
  return payload.map((entry) => {
    if (!isRecord(entry) || !isMatrixRoomId(entry.room_id)) {
      throw new Error("Matrix joined rooms contained an invalid room.");
    }
    return {
      id: entry.room_id,
      name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : entry.room_id,
      type: "channel",
      members: [],
      memberListAvailable: false,
    };
  });
}

export function parseDirectMessages(raw) {
  const payload = parseJson(raw, "Matrix direct messages");
  if (!Array.isArray(payload)) throw new Error("Matrix direct messages returned an invalid response.");
  return payload.map((entry) => {
    if (!isRecord(entry) || !isMatrixRoomId(entry.room_id)) {
      throw new Error("Matrix direct messages contained an invalid room.");
    }
    if (entry.targets !== undefined && entry.targets !== null && (!Array.isArray(entry.targets) || !entry.targets.every(isMatrixUserId))) {
      throw new Error("Matrix direct messages contained invalid participant IDs.");
    }
    const targets = entry.targets || [];
    return {
      id: entry.room_id,
      name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : entry.room_id,
      type: "dm",
      members: targets,
      memberListAvailable: false,
      directUserId: targets.length === 1 ? targets[0] : undefined,
    };
  });
}

const SYNC_STATUS_VALUES = new Set(["initializing", "connected", "syncing", "disconnected", "error"]);

export function parseInvitedRooms(raw) {
  const payload = parseJson(raw, "Matrix invited rooms");
  if (!Array.isArray(payload)) throw new Error("Matrix invited rooms returned an invalid response.");
  return payload.flatMap((entry) => {
    if (!isRecord(entry) || !isMatrixRoomId(entry.room_id)) return [];
    const inviter = isMatrixUserId(entry.inviter) ? entry.inviter : undefined;
    const isDirect = entry.is_direct === true;
    const fallbackName = inviter && isDirect
      ? inviter.slice(1, inviter.indexOf(":"))
      : entry.room_id;
    const name = typeof entry.name === "string" && entry.name.trim()
      ? entry.name.trim()
      : fallbackName;
    return [{
      roomId: entry.room_id,
      name,
      inviter,
      isDirect,
    }];
  });
}

export function parseSyncStatus(raw) {
  const payload = typeof raw === "string" ? parseJson(raw, "Matrix sync status") : raw;
  if (!isRecord(payload)) {
    throw new Error("Matrix sync status returned an invalid response.");
  }
  const status = typeof payload.status === "string" && SYNC_STATUS_VALUES.has(payload.status)
    ? payload.status
    : "unknown";
  const initialSyncComplete = payload.initial_sync_complete === true;
  const error = typeof payload.error === "string" && payload.error.trim()
    ? payload.error.trim()
    : undefined;
  return { status, initialSyncComplete, error };
}

export function parseInvitedRoomsFromSync(payload, currentUserId) {
  if (!isRecord(payload)) {
    throw new Error("Matrix sync returned an invalid response while loading invitations.");
  }
  const rooms = isRecord(payload.rooms) ? payload.rooms : undefined;
  const invite = rooms && isRecord(rooms.invite) ? rooms.invite : undefined;
  if (!invite) return [];

  const results = [];
  for (const [roomId, roomData] of Object.entries(invite)) {
    if (!isMatrixRoomId(roomId)) continue;
    const inviteState = isRecord(roomData) && isRecord(roomData.invite_state)
      ? roomData.invite_state
      : undefined;
    const events = inviteState && Array.isArray(inviteState.events) ? inviteState.events : [];

    let roomName;
    let inviter;
    let isDirect = false;

    for (const ev of events) {
      if (!isRecord(ev) || typeof ev.type !== "string") continue;
      if (ev.type === "m.room.name" && isRecord(ev.content) && typeof ev.content.name === "string" && ev.content.name.trim()) {
        roomName = ev.content.name.trim();
      } else if (ev.type === "m.room.member" && isRecord(ev.content) && ev.content.membership === "invite") {
        const matchesUser = !currentUserId || ev.state_key === currentUserId;
        if (matchesUser) {
          if (isMatrixUserId(ev.sender)) inviter = ev.sender;
          if (ev.content.is_direct === true) isDirect = true;
        }
      }
    }

    const fallbackName = inviter && isDirect
      ? inviter.slice(1, inviter.indexOf(":"))
      : roomId;

    results.push({
      roomId,
      name: roomName || fallbackName,
      inviter,
      isDirect,
    });
  }
  return results;
}

export function applyInviteSyncDelta(existingInvites, payload, currentUserId) {
  if (!isRecord(payload)) {
    throw new Error("Matrix sync returned an invalid response while loading invitations.");
  }
  const rooms = isRecord(payload.rooms) ? payload.rooms : undefined;
  const joined = rooms && isRecord(rooms.join) ? Object.keys(rooms.join) : [];
  const left = rooms && isRecord(rooms.leave) ? Object.keys(rooms.leave) : [];
  const removed = new Set([...joined, ...left]);
  const incoming = parseInvitedRoomsFromSync(payload, currentUserId);
  const byRoomId = new Map();
  for (const invite of existingInvites) {
    if (!removed.has(invite.roomId)) byRoomId.set(invite.roomId, invite);
  }
  for (const invite of incoming) {
    byRoomId.set(invite.roomId, invite);
  }
  return [...byRoomId.values()];
}

export function stableMessageId(message) {
  if (isMatrixEventId(message.eventId)) return message.eventId;
  const input = [message.roomId, message.senderId, message.timestamp, message.type, message.body, message.mediaSource || ""].join("\u001f");
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193) >>> 0;
    second = Math.imul(second ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return `matrix:${first.toString(16)}${second.toString(16)}`;
}

export function sortMessages(messages) {
  return [...messages].sort((left, right) => left.timestamp - right.timestamp || left.id.localeCompare(right.id));
}

export function mergeUniqueMessages(existing, incoming) {
  const seen = new Set(existing.map((message) => message.id));
  const additions = incoming.filter((message) => {
    if (seen.has(message.id)) return false;
    seen.add(message.id);
    return true;
  });
  return sortMessages([...existing, ...additions]);
}

export function inferSafeFileMime(fileName, mimeType) {
  const ext = fileExtension(fileName);
  if (BLOCKED_EXTENSIONS.has(ext)) return undefined;
  const normalizedMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "";
  if (normalizedMime && SAFE_FILE_MIME_TYPES.has(normalizedMime)) {
    return normalizedMime;
  }
  if (!normalizedMime && ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  if (!normalizedMime && ext && !BLOCKED_EXTENSIONS.has(ext)) {
    return "application/octet-stream";
  }
  return undefined;
}

export function safeMediaMime(type, mimeType) {
  const normalizedMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "";
  if (type === "image" && IMAGE_MIME_TYPES.has(normalizedMime)) return normalizedMime;
  if (type === "file" && SAFE_FILE_MIME_TYPES.has(normalizedMime)) return normalizedMime;
  return undefined;
}

export function detectSafeImageMime(bytes) {
  if (!(bytes instanceof Uint8Array)) return undefined;
  const ascii = (start, length) => String.fromCharCode(...bytes.subarray(start, start + length));
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 3) === "PNG") return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  if (ascii(4, 4) === "ftyp" && /^(avif|avis)$/.test(ascii(8, 4))) return "image/avif";
  return undefined;
}

export function fileTypeLabel(mimeType, fileName) {
  const normalizedMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "";
  if (normalizedMime && FILE_TYPE_LABELS[normalizedMime]) {
    return FILE_TYPE_LABELS[normalizedMime];
  }
  const ext = fileExtension(fileName);
  if (ext && EXTENSION_MIME_MAP[ext] && FILE_TYPE_LABELS[EXTENSION_MIME_MAP[ext]]) {
    return FILE_TYPE_LABELS[EXTENSION_MIME_MAP[ext]];
  }
  if (ext) {
    return `${ext.slice(1).toUpperCase()} File`;
  }
  return "File Attachment";
}

export function mediaBytesMatchMime(bytes, mimeType) {
  if (!(bytes instanceof Uint8Array)) return false;
  const normalizedMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "";
  const ascii = (start, length) => String.fromCharCode(...bytes.subarray(start, start + length));
  if (normalizedMime === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (normalizedMime === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 3) === "PNG";
  if (normalizedMime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (normalizedMime === "image/gif") return ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a";
  if (normalizedMime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP";
  if (normalizedMime === "image/avif") return ascii(4, 4) === "ftyp" && /^(avif|avis)$/.test(ascii(8, 4));
  if (ZIP_MIME_TYPES.has(normalizedMime)) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
  }
  if (normalizedMime === "application/gzip") return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (SAFE_FILE_MIME_TYPES.has(normalizedMime)) return true;
  return false;
}
