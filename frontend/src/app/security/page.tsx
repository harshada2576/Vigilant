import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/landing/SiteChrome";

export const metadata: Metadata = { title: "How your data is handled" };

const SECTIONS: [string, string[]][] = [
  ["What the homeserver holds", [
    "Accounts, room membership, message history and uploaded files are stored by the Matrix homeserver your organisation configures.",
    "In a room without encryption, whoever operates that server can read messages and files. In an encrypted room they see who wrote and when, but not the content.",
  ]],
  ["What your browser holds", [
    "Your session, including its access token and device ID, is kept in sessionStorage for the open tab and in IndexedDB so it survives a browser restart. It is not written to localStorage.",
    "The Matrix SDK keeps its own local stores, including encryption keys, in IndexedDB.",
    "Signing out ends the session on the server and removes the saved session. Local SDK stores are deleted where the browser allows it.",
  ]],
  ["Encryption", [
    "Each conversation shows whether Matrix encryption is switched on for it. Rooms and direct messages created in Vigilant do not switch it on.",
    "Vigilant cannot yet verify devices or back up encryption keys. Messages encrypted before a device signed in may be unreadable on it, and may not appear at all.",
  ]],
  ["What goes elsewhere", [
    "The product contains no analytics or advertising code and loads no third-party fonts. The browser talks to the server hosting Vigilant and to your homeserver.",
    "If a directory entry supplies a web address for an avatar, your browser loads the image from that address.",
  ]],
];

export default function SecurityPage() {
  return (
    <div className="paper min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <h1 className="display text-[clamp(2.75rem,7vw,5rem)]">How your data<br />is handled.</h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
          A description of how this client works. Retention, backups and access on the server are decided by whoever runs your homeserver.
        </p>
        <div className="mt-14">
          {SECTIONS.map(([title, paragraphs]) => (
            <section key={title} className="border-t border-input py-10">
              <h2 className="text-2xl font-semibold">{title}</h2>
              {paragraphs.map((text) => (
                <p key={text} className="mt-4 leading-relaxed text-muted-foreground">{text}</p>
              ))}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
