import { SvgXml } from 'react-native-svg';

import { LOGO_MARK_XML, LOGO_ROUNDED_XML } from './brand/logoMarkup';

/** The Learn Kanuri logo, generated from the same source as the app icons (scripts/build-brand.py). */
export function Logo({ size = 96, variant = 'rounded' }: { size?: number; variant?: 'rounded' | 'mark' }) {
  return (
    <SvgXml
      xml={variant === 'rounded' ? LOGO_ROUNDED_XML : LOGO_MARK_XML}
      width={size}
      height={size}
      accessibilityRole="image"
      accessibilityLabel="Learn Kanuri logo"
    />
  );
}
