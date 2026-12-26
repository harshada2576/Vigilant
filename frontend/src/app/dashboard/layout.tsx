"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMatrixStore } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { VigilantMark } from "@/components/brand/VigilantLogo";
import { useOnline } from "@/lib/useOnline";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { ShellContext } from "@/components/dashboard/ShellContext";
import { NewMessageDialog, NewRoomDialog } from "@/components/dashboard/dialogs";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const currentUser = useMatrixStore((state) => state.currentUser);
  const isConnecting = useMatrixStore((state) => state.isConnecting);
  const connectionMode = useMatrixStore((state) => state.connectionMode);
  const syncStatus = useMatrixStore((state) => state.syncStatus);
  const connectionError = useMatrixStore((state) => state.connectionError);

  const [authChecked, setAuthChecked] = React.useState(false);
  const [dialog, setDialog] = React.useState<{ kind: "message"; query: string } | { kind: "room" } | null>(null);

  const actions = React.useMemo(
    () => ({
      openNewMessage: (query = "") => setDialog({ kind: "message", query }),
      openNewRoom: () => setDialog({ kind: "room" }),
    }),
    [],
  );

  // Initialize service
  React.useEffect(() => {
    matrixService.init();
  }, []);

  // Restart sync when the network returns, and retry a failed sync.
  React.useEffect(() => {
    const resume = () => matrixService.resumeSync();
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, []);
  React.useEffect(() => {
    if (!online || syncStatus !== "error") return;
    const timer = setTimeout(() => matrixService.resumeSync(), 5000);
    return () => clearTimeout(timer);
  }, [online, syncStatus]);

  // Check auth and redirect smoothly
  React.useEffect(() => {
    const timer = setTimeout(() => {
      const state = useMatrixStore.getState();
      if (!state.currentUser && !state.isConnecting) {
        if (state.connectionMode === "error") {
          setAuthChecked(true);
        } else {
          router.push("/login");
        }
      } else if (state.currentUser) {
        setAuthChecked(true);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [currentUser, isConnecting, router]);

  if (!currentUser && authChecked && connectionMode === "error") {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 rounded-3xl border bg-surface p-7">
          <AlertCircle className="size-6 text-destructive" aria-hidden="true" />
          <h1 className="text-2xl font-semibold">{connectionError?.phase === "auth" ? "Your session is unavailable" : "Your session could not be restored"}</h1>
          <p role="alert" className="break-words text-muted-foreground">
            {connectionError?.message || "Check the homeserver configuration, then retry or sign in."}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {connectionError?.retryable && (
              <button type="button" className="pill pill-ink" onClick={() => void matrixService.init()}>Retry</button>
            )}
            <button type="button" className="pill pill-line" onClick={() => router.push("/login")}>Go to sign in</button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div role="status" className="flex h-dvh flex-col items-center justify-center gap-4">
        <VigilantMark className="size-12 animate-pulse" />
        <p className="text-sm font-medium text-muted-foreground">{isConnecting ? "Connecting to your homeserver…" : "Restoring your session…"}</p>
      </div>
    );
  }

  // Below `md` the list and the conversation are separate screens.
  const inConversation = /^\/dashboard\/(dm|c)\/.+/.test(pathname);
  const failed = connectionMode === "error" || syncStatus === "error";

  return (
    <ShellContext.Provider value={actions}>
      <div className="flex h-dvh flex-col overflow-hidden">
        {(!online || failed) && (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-foreground px-4 py-2 text-center text-sm text-background">
            <span className="flex items-center gap-2">
              {online ? <AlertCircle className="size-4" aria-hidden="true" /> : <WifiOff className="size-4" aria-hidden="true" />}
              {online ? connectionError?.message || "Synchronisation with your homeserver failed." : "You are offline. New messages will arrive when you reconnect."}
            </span>
            {online && (
              <button type="button" className="font-semibold underline underline-offset-4" onClick={() => matrixService.resumeSync()}>Reconnect now</button>
            )}
          </div>
        )}
        <div className="flex min-h-0 flex-1">
          <Sidebar className={cn("w-full md:w-[19rem] md:shrink-0 xl:w-[21rem]", inConversation && "max-md:hidden")} />
          <main className={cn("flex min-w-0 flex-1 flex-col", !inConversation && "max-md:hidden")}>{children}</main>
        </div>
      </div>
      {dialog?.kind === "message" && <NewMessageDialog initialQuery={dialog.query} onClose={() => setDialog(null)} />}
      {dialog?.kind === "room" && <NewRoomDialog onClose={() => setDialog(null)} />}
    </ShellContext.Provider>
  );
}
