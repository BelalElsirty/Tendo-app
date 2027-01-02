import Svg, { Rect } from 'react-native-svg';
import { usePalette } from '../theme/useTheme';

/** The score bar standing on a stem: a T whose last piece is still to be kept. */
export function Logo({ size = 76 }: { size?: number }) {
  const p = usePalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 76 76" accessibilityLabel="Tendo">
      <Rect x={0} y={6} width={22} height={20} fill={p.text} />
      <Rect x={25} y={6} width={22} height={64} fill={p.text} />
      <Rect x={50} y={6} width={26} height={20} fill={p.accent} />
    </Svg>
  );
}
