import * as React from "react";
import { cn } from "@/lib/utils";

interface VigilantLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
}

/** The mark: a V held open around a single watch point. */
export function VigilantMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" fill="var(--ink)" />
      <path d="M6.5 9.5h5L16 19.2l4.5-9.7h5L18.4 24.5h-4.8z" fill="var(--bg)" />
      <circle cx="16" cy="10.4" r="2.6" fill="var(--signal)" />
    </svg>
  );
}

export function VigilantLogo({ className, size = "md", showWordmark = true }: VigilantLogoProps) {
  const mark = { sm: "size-6", md: "size-8", lg: "size-11" }[size];
  const word = { sm: "text-[15px]", md: "text-lg", lg: "text-2xl" }[size];
  return (
    <span className={cn("inline-flex select-none items-center gap-2.5", className)}>
      <VigilantMark className={mark} />
      {showWordmark ? (
        <span className={cn("wordmark", word)}>Vigilant</span>
      ) : (
        <span className="sr-only">Vigilant</span>
      )}
    </span>
  );
}
export default VigilantLogo;
