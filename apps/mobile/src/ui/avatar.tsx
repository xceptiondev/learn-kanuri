const GLYPHS = new Map<string, string>([
  ['sun', '☀️'],
  ['moon', '🌙'],
  ['star', '⭐'],
  ['camel', '🐪'],
  ['drum', '🥁'],
  ['tree', '🌳'],
  ['fish', '🐟'],
  ['bird', '🐦'],
]);

export function avatarGlyph(name: string): string {
  return GLYPHS.get(name) ?? '🙂';
}

export function AvatarGlyph({ name }: { name: string }) {
  return <>{avatarGlyph(name)}</>;
}
