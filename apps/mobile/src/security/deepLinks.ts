/**
 * Incoming-link allow-list (SPEC §6.7). Links opened from outside the app
 * (another app, a web page, a QR code) can only land on routes listed here.
 * Phase 1 has no public deep links, so every external link opens the start
 * screen, which then routes by the active learner profile. Auth links
 * (verified App Links) are added in Phase 5.
 */
export const EXTERNAL_LINK_ALLOW_LIST: readonly string[] = [];

export function routeForExternalLink(rawPath: string, initial: boolean): string | null {
  let path = '/';
  try {
    const url = new URL(rawPath, 'learnkanuri://app');
    path = url.pathname || '/';
  } catch {
    path = '/';
  }
  if (EXTERNAL_LINK_ALLOW_LIST.includes(path)) return path;
  // Cold start from a link: open the start screen. While running: ignore the link.
  return initial ? '/' : null;
}
