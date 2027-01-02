import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import type { ScoredItem } from '../domain/score';
import { usePalette } from '../theme/useTheme';

const HEIGHT = 38;

/**
 * The day, split by commitment. Each piece is as wide as the points it is worth and fills with the
 * credit earned, so the filled share of the bar is the score. Kept pieces sit first, then the priority.
 */
export function ScoreBar({ items, priorityId }: { items: ScoredItem[]; priorityId: string | null }) {
  const p = usePalette();
  const rank = (i: ScoredItem) => (i.credit >= 1 ? 0 : i.commitment.id === priorityId ? 1 : 2);
  const sorted = [...items].sort((a, b) => rank(a) - rank(b));
  if (!sorted.length) return <View style={{ height: HEIGHT, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.soft }} />;
  return (
    <View style={{ flexDirection: 'row', height: HEIGHT, gap: sorted.length > 12 ? 2 : 3 }}>
      {sorted.map(i => <Piece key={i.commitment.id} points={i.points} credit={i.credit} marked={i.commitment.id === priorityId && i.credit < 1} />)}
    </View>
  );
}

function Piece({ points, credit, marked }: { points: number; credit: number; marked: boolean }) {
  const p = usePalette();
  const reduce = useReducedMotion();
  const f = useSharedValue(credit);
  useEffect(() => {
    f.value = reduce ? credit : withTiming(credit, { duration: 400, easing: Easing.bezier(0.2, 0.8, 0.2, 1) });
  }, [credit, reduce, f]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, f.value)) * 100}%` }));
  return (
    <View style={{ flexGrow: points, flexBasis: 0, borderWidth: marked ? 3 : 1.5, borderColor: marked ? p.mark : credit >= 1 ? p.text : p.soft }}>
      <Animated.View style={[{ height: '100%', backgroundColor: p.text }, fill]} />
    </View>
  );
}
