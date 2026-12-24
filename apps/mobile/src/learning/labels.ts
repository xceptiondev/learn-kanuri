import type { TFunction } from 'i18next';

import type { Entry } from '../content/entries';
import { isPlaceholder } from '../content/pack';

/**
 * Kanuri as shown in lessons. Until reviewers approve the real word, lessons
 * show a clearly marked sample label (never made-up Kanuri) so they can be tried.
 */
export function lessonKanuri(entry: Pick<Entry, 'id' | 'kanuri'>, t: TFunction): { text: string; sample: boolean } {
  return isPlaceholder(entry.kanuri) ? { text: t('learn.sampleLabel', { id: entry.id }), sample: true } : { text: entry.kanuri, sample: false };
}
