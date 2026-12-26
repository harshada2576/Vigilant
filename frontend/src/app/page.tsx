import Link from "next/link";
import { ArrowDown, ArrowUpRight, Check, FileText, Hash, Minus, UserRound } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/landing/SiteChrome";
import { Manifesto } from "@/components/landing/Manifesto";
import { Reveal } from "@/components/motion/Reveal";

const CAPABILITIES = [
  {
    icon: UserRound,
    title: "One to one, first",
    body: "Find a colleague in your server's directory or enter their Matrix ID. Typing indicators, unread counts and full history come with the conversation.",
  },
  {
    icon: Hash,
    title: "Rooms for the work",
    body: "Create a room, invite people by Matrix ID, or join one by address. Invitations wait in your sidebar until you accept or decline them.",
  },
  {
    icon: FileText,
    title: "Files where you said it",
    body: "Images preview inline. PDFs, text, office documents and archives up to 25 MB are checked against their real contents before they are sent.",
  },
];

const TODAY = [
  "Your accounts, rooms and history live on the homeserver your organisation configures.",
  "Rooms that have Matrix encryption switched on are encrypted end to end, and Vigilant labels every conversation as encrypted or not.",
  "Sign-in tokens are never written to localStorage.",
  "No analytics, advertising or third-party fonts in the product.",
];

const NOT_YET = [
  "Conversations started inside Vigilant are not end-to-end encrypted by default.",
  "No device verification or encryption key backup, so a new sign-in may not read older encrypted messages.",
  "No voice or video calls, message search or administrator console.",
];

const AUDIENCES = [
  ["Startups and small teams", "Start with direct messages and a few rooms. There is one screen to learn."],
  ["Companies and organisations", "Keep the conversation record on infrastructure your own team runs and backs up."],
  ["Schools and universities", "Give staff and students accounts on your institution's server, not on a consumer app."],
];

export default function Home() {
  return (
    <div className="paper min-h-dvh">
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-[82rem] items-end gap-10 px-5 pt-8 sm:px-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:pt-14">
          <div className="rise pb-6 lg:pb-20">
            <h1 className="display text-[clamp(2.75rem,10vw,5.6rem)] lg:text-[clamp(2.75rem,5.4vw,4.9rem)]">
              Keep your<br />conversations<br />yours.
            </h1>
            <p className="mt-7 max-w-md text-lg leading-relaxed text-muted-foreground">
              Messages, rooms and files for working teams, on the open Matrix protocol, stored on a server your organisation chooses.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="pill pill-ink">
                Create account <ArrowUpRight className="size-4" />
              </Link>
              <Link href="/login" className="pill pill-line">Sign in</Link>
            </div>
          </div>

          <div className="rise relative min-w-0 lg:-mr-8" style={{ animationDelay: "120ms" }}>
            <div className="overflow-hidden rounded-t-2xl border border-b-0 bg-raised shadow-[0_-12px_60px_-30px_rgb(17_18_16/0.35)] sm:rounded-t-3xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/product/conversation.png"
                width={2560}
                height={1600}
                alt="The Vigilant workspace: a list of people and rooms beside a conversation with a shared PDF."
                className="hidden w-full sm:block"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/product/mobile.png"
                width={780}
                height={1520}
                alt="A Vigilant conversation on a phone."
                className="mx-auto w-full max-w-sm sm:hidden"
              />
            </div>
          </div>
        </section>

        {/* Ink band + manifesto */}
        <div className="bg-[#0b0c0b] text-[#f1f0ea]">
          <div className="border-b border-white/15">
            <div className="mx-auto flex max-w-[82rem] items-center justify-between gap-4 px-5 py-8 text-sm font-medium sm:px-8">
              <span>Open protocol</span>
              <a href="#product" className="flex size-11 items-center justify-center rounded-full bg-[#f1f0ea] text-[#0b0c0b]" aria-label="Scroll to the product">
                <ArrowDown className="size-4" />
              </a>
              <span>Your homeserver</span>
            </div>
          </div>
          <div className="mx-auto max-w-4xl px-5 py-28 text-center sm:px-8 sm:py-40">
            <Manifesto text="A work conversation is part of your organisation's record. It should live on a server you can name, under rules you set, in an open format you can take with you." />
          </div>
        </div>

        {/* Product */}
        <section id="product" className="mx-auto max-w-[82rem] scroll-mt-6 px-5 py-24 sm:px-8 sm:py-32">
          <Reveal>
            <h2 className="max-w-2xl text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02]">
              Everything a working day needs, and little that it doesn&apos;t.
            </h2>
          </Reveal>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {CAPABILITIES.map((item, index) => (
              <Reveal key={item.title} delay={index * 90}>
                <article className="flex h-full flex-col rounded-2xl bg-raised p-7">
                  <item.icon className="size-6" aria-hidden="true" />
                  <h3 className="mt-14 text-2xl font-semibold">{item.title}</h3>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{item.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Privacy */}
        <section id="privacy" className="mx-auto max-w-[82rem] scroll-mt-6 px-5 sm:px-8">
          <Reveal>
            <div className="rounded-3xl border border-input p-6 sm:p-12">
              <div className="grid gap-6 lg:grid-cols-2">
                <h2 className="text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02]">Where privacy stands, plainly.</h2>
                <p className="self-end text-lg leading-relaxed text-muted-foreground">
                  A security product that overstates itself puts people at risk. This is what Vigilant does today and what it does not do yet.
                </p>
              </div>
              <div className="mt-12 grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl bg-raised p-7">
                  <h3 className="text-lg font-semibold">In place today</h3>
                  <ul className="mt-5 space-y-4">
                    {TODAY.map((line) => (
                      <li key={line} className="flex gap-3 leading-relaxed">
                        <Check className="mt-1 size-4 shrink-0 text-ok" aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-[#111210] p-7 text-[#f1f0ea]">
                  <h3 className="text-lg font-semibold">Not yet</h3>
                  <ul className="mt-5 space-y-4">
                    {NOT_YET.map((line) => (
                      <li key={line} className="flex gap-3 leading-relaxed">
                        <Minus className="mt-1 size-4 shrink-0 opacity-60" aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <Link href="/security" className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
                    How your data is handled <ArrowUpRight className="size-4" />
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Matrix */}
        <section id="matrix" className="mx-auto max-w-[82rem] scroll-mt-6 px-5 py-24 sm:px-8 sm:py-32">
          <Reveal>
            <div className="max-w-2xl">
              <h2 className="text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02]">No single company in the middle.</h2>
              <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                Matrix is an open standard for communication. Anyone can run a server, and servers that allow federation can talk to each other, the way email does.
              </p>
            </div>
            <ol className="mt-14 grid gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-3">
              {[
                ["Your browser", "Vigilant runs the Matrix Rust SDK, compiled to WebAssembly. It signs in, syncs and sends."],
                ["Your homeserver", "Holds accounts, room membership and message history. Your administrators set the rules."],
                ["Other servers", "If federation is enabled, people on other Matrix servers can join your rooms. If it isn't, nothing leaves."],
              ].map(([title, body], index) => (
                <li key={title} className="bg-surface p-7">
                  <span className="font-heading text-sm font-semibold text-signal">{index + 1}</span>
                  <h3 className="mt-8 text-2xl font-semibold">{title}</h3>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </Reveal>
        </section>

        {/* Audiences */}
        <section className="mx-auto max-w-[82rem] px-5 pb-24 sm:px-8 sm:pb-32">
          <Reveal>
            <dl className="border-t border-input">
              {AUDIENCES.map(([name, body]) => (
                <div key={name} className="grid gap-2 border-b border-input py-8 md:grid-cols-2">
                  <dt className="font-heading text-2xl font-semibold tracking-tight">{name}</dt>
                  <dd className="max-w-md text-lg leading-relaxed text-muted-foreground">{body}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>

        {/* CTA */}
        <section className="bg-[#0b0c0b] px-5 py-24 text-center text-[#f1f0ea] sm:py-32">
          <h2 className="display text-[clamp(2.75rem,8vw,6.5rem)]">Open the door<br />to your own room.</h2>
          <p className="mx-auto mt-6 max-w-md text-lg opacity-75">Sign in with your Matrix account, or create one if your server allows registration.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/register" className="pill bg-[#f1f0ea] text-[#0b0c0b]">Create account</Link>
            <Link href="/login" className="pill border border-white/30">Sign in</Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
