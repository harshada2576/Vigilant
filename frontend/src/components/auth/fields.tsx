"use client";

import * as React from "react";
import { AlertCircle, Eye, EyeOff, Loader2, WifiOff } from "lucide-react";
import { useOnline } from "@/lib/useOnline";

export function AuthError({ message }: { message: string }) {
  const online = useOnline();
  if (!online) {
    return (
      <p role="alert" className="mb-5 flex gap-2.5 rounded-xl border border-warn/40 p-3.5 text-sm text-warn">
        <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        You are offline. Reconnect to reach your homeserver.
      </p>
    );
  }
  if (!message) return null;
  return (
    <p role="alert" className="mb-5 flex gap-2.5 rounded-xl border border-destructive/40 p-3.5 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
}

export function Field({ id, label, hint, type = "text", ...props }: FieldProps) {
  const [reveal, setReveal] = React.useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && reveal ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={isPassword ? "field pr-12" : "field"}
          {...props}
        />
        {isPassword && (
          <button type="button" onClick={() => setReveal(!reveal)} className="icon-btn absolute right-0.5 top-0.5" aria-label={reveal ? "Hide password" : "Show password"}>
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SubmitButton({ loading, busyLabel, children }: { loading: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={loading} className="pill pill-ink mt-2 w-full disabled:opacity-70">
      {loading ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
