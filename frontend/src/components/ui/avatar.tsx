import * as React from "react";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/services/matrixPayload.mjs";

interface AvatarProps {
  name: string;
  src?: string;
  status?: "online" | "offline" | "away" | "busy";
  size?: "sm" | "md" | "lg" | "xl";
  /** Rooms are drawn as squircles, people as circles. */
  shape?: "person" | "room";
  className?: string;
}

const TONES = ["#2440d8", "#7a3e2b", "#1f6b52", "#6b2f6e", "#8a6100", "#22586e", "#8f2d45", "#3f4a3a"];

export function Avatar({ name, src, status, size = "md", shape = "person", className }: AvatarProps) {
  const safeSrc = safeHttpUrl(src);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const showInitials = !safeSrc || failedSrc === safeSrc;

  const parts = name.replace(/^[@#!]/, "").trim().split(/[\s._-]+/).filter(Boolean);
  const initials = (parts.length >= 2 ? parts[0][0] + parts[1][0] : (parts[0] ?? "?").slice(0, 2)).toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (name.charCodeAt(i) + ((hash << 5) - hash)) | 0;

  const sizes = { sm: "size-8 text-[11px]", md: "size-11 text-[13px]", lg: "size-14 text-base", xl: "size-20 text-2xl" };
  const dot = { online: "bg-ok", busy: "bg-destructive", away: "bg-warn", offline: "bg-muted-foreground" };

  return (
    <span className={cn("relative inline-block shrink-0 select-none", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "flex items-center justify-center overflow-hidden font-semibold text-white",
          shape === "room" ? "rounded-[32%]" : "rounded-full",
          sizes[size],
        )}
        style={showInitials ? { backgroundColor: TONES[Math.abs(hash) % TONES.length] } : undefined}
      >
        {showInitials ? (
          initials
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={safeSrc} alt="" className="size-full object-cover" onError={() => setFailedSrc(safeSrc || "")} />
        )}
      </span>
      {status && (
        <>
          <span className={cn("absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-surface", dot[status])} />
          <span className="sr-only">{{ online: "Online", busy: "Do not disturb", away: "Away", offline: "Offline" }[status]}</span>
        </>
      )}
    </span>
  );
}
