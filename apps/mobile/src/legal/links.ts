import { Linking } from 'react-native';

import { config } from '../config';

export type LegalPage = 'privacy' | 'terms' | 'delete-account';

export function legalUrl(page: LegalPage, base = config.legalUrl): string {
  return `${base}/${page}.html`;
}

/** Opens a policy page in the phone's browser. */
export async function openLegal(page: LegalPage): Promise<void> {
  await Linking.openURL(legalUrl(page));
}
