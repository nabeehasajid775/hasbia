/** Only allow redirects back into this app (no protocol-relative or absolute URLs). */
export function safeNext(next: unknown, fallback = "/spaces"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
