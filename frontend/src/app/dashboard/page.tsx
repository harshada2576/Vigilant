"use client";

import * as React from "react";
import { Hash, SquarePen } from "lucide-react";
import { useMatrixStore } from "@/store/matrixStore";
import { ShellContext } from "@/components/dashboard/ShellContext";
import { CopyButton } from "@/components/dashboard/CopyButton";

export default function DashboardHome() {
  const currentUser = useMatrixStore((state) => state.currentUser);
  const hasRooms = useMatrixStore((state) => state.rooms.length > 0);
  const { openNewMessage, openNewRoom } = React.useContext(ShellContext);

  return (
    <div className="scroller flex flex-1 overflow-y-auto p-8">
      <div className="rise m-auto w-full max-w-md">
        <h1 className="text-4xl font-semibold leading-tight">
          {hasRooms ? "Choose a conversation." : "Start your first conversation."}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          {hasRooms ? "Or start a new one." : "Message a colleague directly, or set up a room for a team."}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" className="pill pill-ink" onClick={() => openNewMessage()}>
            <SquarePen className="size-4" aria-hidden="true" /> New message
          </button>
          <button type="button" className="pill pill-line" onClick={openNewRoom}>
            <Hash className="size-4" aria-hidden="true" /> Create or join a room
          </button>
        </div>
        {currentUser && (
          <div className="mt-12 border-t pt-5">
            <p className="text-sm text-muted-foreground">Share your Matrix ID so people can reach you.</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="truncate text-sm font-semibold">{currentUser.id}</code>
              <CopyButton value={currentUser.id} label="Copy your Matrix ID" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
