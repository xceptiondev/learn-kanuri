import { routeForExternalLink } from '../security/deepLinks';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    return routeForExternalLink(path, initial);
  } catch {
    return '/';
  }
}
