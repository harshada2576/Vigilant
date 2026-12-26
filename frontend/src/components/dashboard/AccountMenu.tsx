"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, LogOut, MoreHorizontal, ShieldQuestion } from "lucide-react";
import { useMatrixStore, type User } from "@/store/matrixStore";
import { matrixService } from "@/services/matrixService";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";

const STATUSES = [
  ["online", "Online", "bg-ok"],
  ["busy", "Do not disturb", "bg-destructive"],
  ["away", "Away", "bg-warn"],
  ["offline", "Appear offline", "bg-muted-foreground"],
] as const;

function subscribeNever() {
  return () => {};
}

export function AccountMenu() {
  const currentUser = useMatrixStore((state) => state.currentUser);
  const [open, setOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [error, setError] = React.useState("");
  const [asked, setAsked] = React.useState<NotificationPermission | null>(null);
  const initial = React.useSyncExternalStore(subscribeNever, () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), () => "unsupported");
  const permission = asked ?? initial;

  const changeStatus = async (status: NonNullable<User["status"]>) => {
    setError("");
    try {
      await matrixService.setUserPresence(status);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your status.");
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      await matrixService.logout();
      window.location.href = "/";
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Sign-out could not be confirmed by the homeserver.";
      useMatrixStore.getState().setConnectionMode("error");
      useMatrixStore.getState().setConnectionError({ phase: "auth", message, retryable: false });
      setSigningOut(false);
      setConfirm(false);
    }
  };

  if (!currentUser) return null;
  const status = STATUSES.find(([key]) => key === currentUser.status);

  return (
    <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted" aria-haspopup="dialog">
        <Avatar name={currentUser.name} status={currentUser.status} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{currentUser.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{status ? status[1] : "Status not set"}</span>
        </span>
        <MoreHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Account and status</span>
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Your account">
        <div className="space-y-5 pb-3">
          <div className="flex items-center gap-3">
            <Avatar name={currentUser.name} size="lg" />
            <div className="min-w-0">
              <p className="text-base font-semibold">{currentUser.name}</p>
              <div className="flex items-center gap-1">
                <p className="truncate text-muted-foreground">{currentUser.id}</p>
                <CopyButton value={currentUser.id} label="Copy your Matrix ID" />
              </div>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold">Status</legend>
            <div className="grid grid-cols-2 gap-2">
              {STATUSES.map(([key, label, dot]) => (
                <button key={key} type="button" aria-pressed={currentUser.status === key} onClick={() => void changeStatus(key)} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left hover:bg-muted", currentUser.status === key && "border-foreground")}>
                  <span className={cn("size-2.5 shrink-0 rounded-full", dot)} />
                  {label}
                </button>
              ))}
            </div>
            {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
          </fieldset>

          <div className="space-y-1 border-t pt-3">
            {permission !== "unsupported" && (
              <button type="button" disabled={permission !== "default"} onClick={() => void Notification.requestPermission().then(setAsked)} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent">
                <Bell className="size-4" aria-hidden="true" />
                {permission === "granted" ? "Desktop notifications are on" : permission === "denied" ? "Notifications are blocked in browser settings" : "Turn on desktop notifications"}
              </button>
            )}
            <Link href="/security" target="_blank" className="flex items-center gap-3 rounded-xl p-2.5 hover:bg-muted">
              <ShieldQuestion className="size-4" aria-hidden="true" /> How your data is handled
            </Link>
            <button type="button" onClick={() => { setOpen(false); setConfirm(true); }} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-destructive hover:bg-muted">
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        title="Sign out?"
        footer={
          <>
            <button type="button" className="pill pill-line" onClick={() => setConfirm(false)}>Stay signed in</button>
            <button type="button" className="pill pill-ink" disabled={signingOut} onClick={() => void signOut()}>{signingOut ? "Signing out…" : "Sign out"}</button>
          </>
        }
      >
        <p className="leading-relaxed text-muted-foreground">
          The session on this device is cleared and the homeserver is asked to end it. Messages encrypted for this device may not be readable after you sign in again.
        </p>
      </Modal>
    </div>
  );
}
