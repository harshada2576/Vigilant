"use client";

import { VigilantMark } from "@/components/brand/VigilantLogo";

export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  return (
    <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <VigilantMark className="size-12" />
      <h1 className="text-4xl font-semibold">Something went wrong.</h1>
      <p className="text-muted-foreground">Your messages are on the homeserver. Try this screen again.</p>
      <button type="button" className="pill pill-ink" onClick={reset}>Try again</button>
    </main>
  );
}
