/**
 * Content categories. The list lives in categories.json so the content tools
 * (content/tools/*.mjs) and the app share one source. It must match the
 * "Categories" tab of the Learn Kanuri content template.
 */
import list from './categories.json';

export const CATEGORIES: readonly string[] = list;

export function isCategory(value: string | null | undefined): boolean {
  return CATEGORIES.includes(value ?? '');
}
