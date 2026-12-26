import Link from "next/link";
import { VigilantLogo } from "@/components/brand/VigilantLogo";

const LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#privacy", label: "Privacy" },
  { href: "/#matrix", label: "Matrix" },
  { href: "/security", label: "Your data" },
];

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-[82rem] items-center justify-between gap-3 px-5 py-5 sm:px-8">
      <Link href="/" className="rounded-lg">
        <VigilantLogo />
      </Link>
      <nav aria-label="Main" className="hidden rounded-full bg-raised p-1 lg:flex">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="rounded-full px-5 py-2 text-sm font-medium transition-colors hover:bg-foreground hover:text-background">
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-1 sm:gap-2">
        <Link href="/login" className="pill hover:bg-muted max-sm:px-3">Sign in</Link>
        <Link href="/register" className="pill pill-ink max-sm:px-4">Create account</Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-[82rem] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div className="space-y-3">
          <VigilantLogo size="sm" />
          <p className="max-w-sm text-sm text-muted-foreground">Private communication for working teams, built on the open Matrix protocol.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="py-1 hover:underline">{link.label}</Link>
          ))}
          <Link href="/login" className="py-1 hover:underline">Sign in</Link>
          <Link href="/register" className="py-1 hover:underline">Create account</Link>
        </nav>
      </div>
    </footer>
  );
}
