import type { Entry } from './entries';
import { isPlaceholder } from './pack';

/** What to show for an entry's Kanuri: the word itself, or nothing while it awaits review. */
export function kanuriOf(entry: Pick<Entry, 'kanuri'>): string | null {
  return isPlaceholder(entry.kanuri) ? null : entry.kanuri;
}
