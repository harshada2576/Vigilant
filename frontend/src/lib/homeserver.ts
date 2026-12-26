/** Display-only helper: the host of the configured homeserver, if any. */
export function homeserverHost(): string | null {
  const configured = process.env.NEXT_PUBLIC_HOMESERVER_URL?.trim();
  if (!configured) return null;
  try {
    return new URL(configured).host;
  } catch {
    return null;
  }
}
