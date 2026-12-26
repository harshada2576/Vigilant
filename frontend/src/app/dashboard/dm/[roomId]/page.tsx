"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { ChatWindow } from "@/components/dashboard/ChatWindow";

export default function DirectMessageChatPage() {
  const { roomId: rawRoomId } = useParams<{ roomId: string }>();
  const roomId = rawRoomId ? decodeURIComponent(rawRoomId) : "";

  if (!roomId) return null;

  return <ChatWindow roomId={roomId} />;
}
