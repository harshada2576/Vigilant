"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { ChatWindow } from "@/components/dashboard/ChatWindow";

export default function ChannelChatPage() {
  const params = useParams();
  const rawChannelId = params?.channelId as string;
  const channelId = rawChannelId ? decodeURIComponent(rawChannelId) : "";

  if (!channelId) return null;

  return <ChatWindow roomId={channelId} />;
}
