import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GUTTER } from '../theme/tokens';
import { SurfaceContext, usePalette, useTheme } from '../theme/useTheme';
import { T } from './kit';

/** Bottom sheet on the panel surface: scrim, grab handle, capped at 88% height. */
export function Sheet({ visible, onClose, children, title, dismissable = true, label }: {
  visible: boolean; onClose: () => void; children: ReactNode; title?: string; dismissable?: boolean; label?: string;
}) {
  const p = usePalette('panel');
  const { scrim } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismissable ? onClose : undefined} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: scrim }}
          onPress={dismissable ? onClose : undefined}
          accessibilityLabel="Close"
          accessible={dismissable}
        />
        <Animated.View
          entering={reduce ? undefined : FadeInDown.duration(220)}
          accessibilityViewIsModal
          accessibilityLabel={label ?? title}
          role="dialog"
          style={{
            maxHeight: height * 0.88, backgroundColor: p.bg,
            width: '100%', maxWidth: 480, alignSelf: 'center',
          }}
        >
          <SurfaceContext.Provider value="panel">
          <ScrollView contentContainerStyle={{ paddingTop: 22, paddingHorizontal: GUTTER, paddingBottom: Math.max(40, insets.bottom + 24) }} keyboardShouldPersistTaps="handled">
            {dismissable ? <View style={{ width: 38, height: 4, backgroundColor: p.line, alignSelf: 'center', marginBottom: 18 }} /> : null}
            {title ? <T w={700} size={24} style={{ lineHeight: 29 }} accessibilityRole="header">{title}</T> : null}
            {children}
          </ScrollView>
          </SurfaceContext.Provider>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Rows inside the actions sheet. */
export function ActionList({ items }: { items: { key: string; label: string; note: string; danger?: boolean; onPress: () => void }[] }) {
  const p = usePalette();
  return (
    <View style={{ marginTop: 12 }}>
      {items.map((a, i) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          accessibilityRole="button"
          accessibilityHint={a.note}
          style={({ pressed }) => ({
            marginHorizontal: -GUTTER, paddingHorizontal: GUTTER, paddingVertical: 13, minHeight: 52, backgroundColor: pressed ? p.fill : 'transparent',
            borderTopWidth: i ? 1 : 0, borderTopColor: p.line,
          })}
        >
          <T size={17} w={600} danger={a.danger}>{a.label}</T>
          <T soft size={13} style={{ marginTop: 2 }}>{a.note}</T>
        </Pressable>
      ))}
    </View>
  );
}
