import * as React from "react";
import Link from "next/link";
import { VigilantLogo, VigilantMark } from "@/components/brand/VigilantLogo";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footerLinkText: string;
  footerLinkHref: string;
  footerLinkLabel: string;
}

export function AuthShell({ title, subtitle, children, footerLinkText, footerLinkHref, footerLinkLabel }: AuthShellProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-[#0b0c0b] p-12 text-[#f1f0ea] lg:flex">
        <Link href="/" className="flex items-center gap-2.5 self-start rounded-lg">
          <VigilantMark className="size-8 rounded-[9px] ring-1 ring-white/25" />
          <span className="wordmark text-lg">Vigilant</span>
        </Link>
        <p className="display text-[clamp(2.75rem,4.6vw,4.75rem)]">Keep your<br />conversations<br />yours.</p>
        <p className="max-w-sm leading-relaxed opacity-70">
          Your password goes to your homeserver to sign you in. Vigilant keeps no accounts of its own.
        </p>
      </aside>

      <div className="flex min-w-0 flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="self-start rounded-lg lg:invisible">
          <VigilantLogo />
        </Link>
        <main className="rise mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-4xl font-semibold">{title}</h1>
          <p className="mt-3 text-muted-foreground">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <p className="mt-8 text-sm text-muted-foreground">
            {footerLinkText}{" "}
            <Link href={footerLinkHref} className="font-semibold text-foreground underline underline-offset-4">{footerLinkLabel}</Link>
          </p>
        </main>
      </div>
    </div>
  );
}
