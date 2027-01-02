import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GUTTER } from '../theme/tokens';
import { usePalette } from '../theme/useTheme';
import { T } from './kit';

const LABELS: Record<string, string> = { today: 'Today', groups: 'Groups', progress: 'Progress', you: 'You' };

/** Today, Groups, Progress, You: words, with a rule under the one you're on. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: p.line, backgroundColor: p.bg, paddingTop: 6, paddingHorizontal: GUTTER - 8, paddingBottom: Math.max(insets.bottom, 12) }}
    >
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const key = route.name.split('/')[0];
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={LABELS[key]}
            onPress={() => {
              if (!focused) navigateToTab(route.key);
              // Re-tapping Today returns to its root from the score or Manage screens.
              else if (key === 'today') router.dismissTo('/today');
            }}
            style={{ paddingHorizontal: 8, minHeight: 48, minWidth: 48, justifyContent: 'center' }}
          >
            <View style={{ borderBottomWidth: 3, borderBottomColor: focused ? p.mark : 'transparent', paddingBottom: 4, paddingTop: 7 }}>
              <T size={16} w={focused ? 700 : 500} soft={!focused} maxFontSizeMultiplier={1.4}>{LABELS[key]}</T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
