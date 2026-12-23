import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { colors } from './theme';

/**
 * Woven-diamond band inspired by Sahel textiles (original geometric motif).
 * Decorative only: hidden from screen readers.
 */
export const WovenBand = memo(function WovenBand({
  width,
  height = 18,
  opacity = 0.9,
}: {
  width: number;
  height?: number;
  opacity?: number;
}) {
  const size = height;
  const step = size * 1.35;
  const count = Math.max(1, Math.floor(width / step));
  const palette = [colors.gold500, colors.sand100, colors.clay600, colors.sand100];
  const offset = (width - (count - 1) * step) / 2;
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => {
        const x = offset + i * step;
        const y = height / 2;
        const h = size / 2;
        return (
          <Path
            key={i}
            d={`M${x} ${y - h} L${x + h} ${y} L${x} ${y + h} L${x - h} ${y} Z`}
            fill={palette[i % palette.length]}
            opacity={opacity}
          />
        );
      })}
    </Svg>
  );
});

/** Faint diamond lattice used as a texture behind hero headers. */
export const DiamondLattice = memo(function DiamondLattice({ width, height }: { width: number; height: number }) {
  const cell = 34;
  const paths: string[] = [];
  for (let y = 0; y < height + cell; y += cell) {
    for (let x = (y / cell) % 2 === 0 ? 0 : cell / 2; x < width + cell; x += cell) {
      paths.push(`M${x} ${y - 7} L${x + 7} ${y} L${x} ${y + 7} L${x - 7} ${y} Z`);
    }
  }
  return (
    <Svg
      width={width}
      height={height}
      style={{ position: 'absolute', top: 0, left: 0 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={paths.join(' ')} fill={colors.sand50} opacity={0.06} />
    </Svg>
  );
});
