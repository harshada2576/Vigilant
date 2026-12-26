import Link from "next/link";
import { VigilantMark } from "@/components/brand/VigilantLogo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <VigilantMark className="size-12" />
      <h1 className="text-4xl font-semibold">That page isn&apos;t here.</h1>
      <p className="text-muted-foreground">The address may be mistyped, or the page has moved.</p>
      <div className="flex gap-3">
        <Link href="/dashboard" className="pill pill-ink">Open Vigilant</Link>
        <Link href="/" className="pill pill-line">Home</Link>
      </div>
    </main>
  );
}
