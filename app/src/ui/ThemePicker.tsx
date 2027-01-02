import { Pressable, View } from 'react-native';
import { useTendo } from '../state/store';
import { canBePureBlack, THEME_NAMES, themeFor, themes } from '../theme/tokens';
import { usePalette } from '../theme/useTheme';
import { Check, CheckRow, Muted, T } from './kit';

/** Three colour themes, each shown as its own 60-30-10, plus a pure black background for the dark ones. */
export function ThemePicker() {
  const p = usePalette();
  const current = useTendo(s => s.settings.theme);
  const pureBlack = useTendo(s => s.settings.pureBlack);
  const update = useTendo(s => s.updateSettings);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }} accessibilityRole="radiogroup">
        {THEME_NAMES.map(name => {
          const on = current === name;
          const t = themeFor(name, pureBlack);
          return (
            <Pressable key={name} onPress={() => update({ theme: name })} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={t.label} accessibilityHint={t.note} style={{ flex: 1 }}>
              <View style={{ borderWidth: on ? 3 : 1.5, borderColor: on ? p.text : p.line, padding: on ? 3 : 4.5 }}>
                <View style={{ height: 96 }}>
                  <View style={{ flex: 6, backgroundColor: t.ground.bg, padding: 9, justifyContent: 'flex-end' }}>
                    <View style={{ height: 7, width: '55%', backgroundColor: t.ground.text }} />
                  </View>
                  <View style={{ flex: 1, backgroundColor: t.band.bg }} />
                  <View style={{ flex: 3, backgroundColor: t.panel.bg }} />
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                <T size={14} w={on ? 700 : 500}>{t.label}</T>
                {on ? <Check size={12} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Muted style={{ marginTop: 6 }}>{themes[current]?.note ?? themes.teal.note}</Muted>
      {canBePureBlack(current) ? (
        <CheckRow role="switch" label="Pure black background" note="Easier on OLED screens at night." on={pureBlack} onPress={() => update({ pureBlack: !pureBlack })} style={{ marginTop: 14 }} />
      ) : null}
    </>
  );
}
