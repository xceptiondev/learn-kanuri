/**
 * Search that forgives spelling: learners can type Kanuri without its special
 * letters (ǝ → e) and Hausa without its hooked letters (ɗ → d), in any case,
 * with or without accents. The same folding is applied to stored text and to
 * what the learner types, so they always meet.
 */
const LETTER_MAP: Record<string, string> = {
  ǝ: 'e',
  ə: 'e',
  ɛ: 'e',
  ɨ: 'i',
  ɍ: 'r',
  ɔ: 'o',
  ŋ: 'ng',
  ɓ: 'b',
  ɗ: 'd',
  ƙ: 'k',
  ƴ: 'y',
  ʼ: '',
  '’': '',
  "'": '',
};

export function foldForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // accents and other combining marks
    .replace(/[ǝəɛɨɍɔŋɓɗƙƴʼ’']/gu, (ch) => LETTER_MAP[ch] ?? '') // eslint-disable-line security/detect-object-injection -- ch is one of the listed letters
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Words of a query, folded; at most 6, each at most 40 characters. */
export function searchTokens(query: string): string[] {
  return foldForSearch(query)
    .split(' ')
    .filter(Boolean)
    .slice(0, 6)
    .map((t) => t.slice(0, 40));
}

/** Escapes LIKE wildcards so a learner's % or _ is matched literally. */
export function likePattern(token: string): string {
  return `%${token.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export interface SearchableFields {
  kanuri: string;
  english: string;
  hausa?: string | null;
  exampleKanuri?: string | null;
  exampleEnglish?: string | null;
}

/** The text stored with each entry for searching. Placeholders are not searchable as Kanuri. */
export function buildSearchText(e: SearchableFields, kanuriIsPlaceholder: boolean): string {
  return foldForSearch(
    [kanuriIsPlaceholder ? '' : e.kanuri, e.english, e.hausa ?? '', e.exampleKanuri ?? '', e.exampleEnglish ?? ''].join(' '),
  );
}
