import { useContext, type ReactNode } from 'react';
import {
  Pressable, ScrollView, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { fonts, GUTTER, numberFont, type FontWeight, type SurfaceName } from '../theme/tokens';
import { SurfaceContext, usePalette } from '../theme/useTheme';

type TProps = TextProps & {
  w?: FontWeight; size?: number;
  /** Secondary text. */
  soft?: boolean;
  danger?: boolean;
  /** An underlined, tappable phrase. */
  link?: boolean;
  color?: string;
};

/** Archivo text in the colour of the surface it sits on. Body 500, controls 600, headings 700. */
export function T({ w, size = 15, soft, danger, link, color, style, ...rest }: TProps) {
  const p = usePalette();
  return (
    <Text
      {...rest}
      style={[{
        fontFamily: fonts[w ?? (link ? 600 : 500)], fontSize: size, color: color ?? (danger ? p.danger : soft ? p.soft : p.text),
        letterSpacing: size >= 20 ? -0.016 * size : 0, textDecorationLine: link ? 'underline' : 'none',
      }, style]}
    />
  );
}

/** Numbers: Archivo Narrow Bold. */
export function Num({ children, size = 22, soft, style }: { children: ReactNode; size?: number; soft?: boolean; style?: StyleProp<TextStyle> }) {
  const p = usePalette();
  return (
    <Text maxFontSizeMultiplier={size > 60 ? 1.2 : undefined}
      style={[{ fontFamily: numberFont, fontSize: size, color: soft ? p.soft : p.text, includeFontPadding: false }, style]}>
      {children}
    </Text>
  );
}

/** The day's number beside a line about it. Before there is a score, the line stands alone. */
export function HeadlineScore({ value, children }: { value: string; children: ReactNode }) {
  const { width } = useWindowDimensions();
  // Three digits need room beside them on narrow phones.
  const size = value.length < 3 ? 124 : width < 350 ? 84 : 108;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 18 }}>
      {value === '—' ? null : <Num size={size} style={{ lineHeight: size, marginBottom: -size * 0.11, marginLeft: -3 }}>{value}</Num>}
      <View style={{ flex: 1, paddingBottom: 2 }}>{children}</View>
    </View>
  );
}

/** Screen title or question. */
export function Display({ size = 34, children, style }: { size?: number; children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <T w={700} size={size} accessibilityRole="header" style={[{ lineHeight: size * 1.1 }, style]}>{children}</T>;
}

/** Section heading, in sentence case. */
export function Heading({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <T w={700} size={18} accessibilityRole="header" style={[{ marginTop: 30, marginBottom: 12, letterSpacing: -0.2 }, style]}>{children}</T>;
}

export function Muted({ children, size = 13, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  return <T soft size={size} style={[{ lineHeight: size * 1.5 }, style]}>{children}</T>;
}

export function Body({ children, size = 15, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  return <T soft size={size} style={[{ lineHeight: size * 1.5 }, style]}>{children}</T>;
}

/** A full-width band in one of the theme's other colours. Everything inside picks up that surface's palette. */
export function Surface({ kind, children, style }: { kind: SurfaceName; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette(kind);
  return (
    <SurfaceContext.Provider value={kind}>
      <View style={[{ backgroundColor: p.bg, marginHorizontal: -GUTTER, paddingHorizontal: GUTTER }, style]}>{children}</View>
    </SurfaceContext.Provider>
  );
}

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
}

export function Screen({ children, scroll = true }: ScreenProps) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: Math.max(insets.top + 12, 54), paddingHorizontal: GUTTER, paddingBottom: Math.max(insets.bottom + 8, 28) };
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={[pad, { flexGrow: 1 }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[pad, { flex: 1 }]}>{children}</View>
      )}
    </View>
  );
}

export const Spacer = ({ h = 0, flex }: { h?: number; flex?: boolean }) => <View style={flex ? { flex: 1, minHeight: h } : { height: h }} />;

/** Title row at the top of a screen: what it is on the left, where you are on the right. */
export function TopLine({ left, right, header }: { left: string; right?: string; header?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <T accessibilityRole={header ? 'header' : undefined}>{left}</T>
      {right ? <T soft>{right}</T> : null}
    </View>
  );
}

export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={'Back to ' + label} hitSlop={12}
      style={{ alignSelf: 'flex-start', minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Chevron left />
      <T w={600}>{label}</T>
    </Pressable>
  );
}

function Chevron({ left }: { left?: boolean }) {
  const p = usePalette();
  return (
    <Svg width={8} height={13} viewBox="0 0 8 13">
      <Path d={left ? 'M7 1 1.5 6.5 7 12' : 'M1 1l5.5 5.5L1 12'} fill="none" stroke={p.text} strokeWidth={2} />
    </Svg>
  );
}

type ButtonKind = 'primary' | 'outline' | 'danger';

export function Button({ label, onPress, kind = 'primary', disabled, style, small, accessibilityHint }: {
  label: string; onPress?: () => void; kind?: ButtonKind; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean; accessibilityHint?: string;
}) {
  const p = usePalette();
  const solid = kind === 'primary' && !disabled;
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [{
        backgroundColor: solid ? p.accent : 'transparent', paddingVertical: small ? 14 : 18, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1.5, borderColor: solid ? p.accent : disabled ? p.line : kind === 'danger' ? p.danger : p.soft,
        minHeight: 48, opacity: pressed && !disabled ? 0.8 : 1,
      }, style]}
    >
      <T w={700} size={small ? 15 : 17} color={solid ? p.onAccent : disabled ? p.soft : kind === 'danger' ? p.danger : p.text} style={{ textAlign: 'center', letterSpacing: 0 }}>{label}</T>
    </Pressable>
  );
}

/** A text button. Underlined when it sits beside text; centred ones under a main button are plain. */
export function TextLink({ label, onPress, size = 14, center, style }: { label: string; onPress: () => void; size?: number; center?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={[{ paddingVertical: center ? 12 : 6, alignSelf: center ? 'center' : 'flex-start' }, style]}>
      <T w={600} size={center ? Math.max(size, 15) : size} link={!center} style={center ? { textAlign: 'center' } : undefined}>{label}</T>
    </Pressable>
  );
}

/** Small square choice: solid when chosen. */
export function Chip({ label, active, onPress, compact, style }: { label: string; active?: boolean; onPress?: () => void; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!active }}
      style={[{
        paddingVertical: 10, paddingHorizontal: compact ? 12 : 15, borderWidth: 1.5, minHeight: 44, justifyContent: 'center',
        borderColor: active ? p.text : p.line, backgroundColor: active ? p.text : 'transparent',
      }, style]}
    >
      <T w={600} size={14} color={active ? p.bg : p.text}>{label}</T>
    </Pressable>
  );
}

export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, style]}>{children}</View>;
}

export function Check({ size = 18, color }: { size?: number; color?: string }) {
  const p = usePalette();
  return (
    <Svg width={size} height={(size * 10) / 13} viewBox="0 0 13 10">
      <Path d="M1 5l4 4 7-8" fill="none" stroke={color ?? p.text} strokeWidth={2} />
    </Svg>
  );
}

/** Square tick box used on rows, onboarding and consent. */
export function Box({ on, size = 24, dash }: { on: boolean; size?: number; dash?: boolean }) {
  const p = usePalette();
  return (
    <View style={{
      width: size, height: size, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
      borderColor: dash ? p.soft : p.text, backgroundColor: on ? p.text : 'transparent',
    }}>
      {on ? <Check size={13} color={p.bg} /> : dash ? <View style={{ width: 11, height: 2, backgroundColor: p.soft }} /> : null}
    </View>
  );
}

/**
 * One line in a list of choices. The chosen one becomes a full-width band in the opposite surface's
 * colours, so it stands out on the screen and in sheets alike.
 */
export function OptionRow({ label, note, on, onPress, big, disabled, accessibilityLabel }: {
  label: string; note?: string; on: boolean; onPress: () => void; big?: boolean; disabled?: boolean; accessibilityLabel?: string;
}) {
  const p = usePalette();
  const opposite: SurfaceName = useContext(SurfaceContext) === 'panel' ? 'ground' : 'panel';
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: big ? 62 : 56, paddingVertical: big ? 12 : 11 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={big ? 27 : 17} w={on ? 700 : 600} soft={disabled}>{label}</T>
        {note ? <T soft size={13} style={{ marginTop: 3 }}>{note}</T> : null}
      </View>
      {on ? <Check size={big ? 24 : 18} /> : null}
    </View>
  );
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !!disabled }} accessibilityLabel={accessibilityLabel}>
      {on ? <Surface kind={opposite} style={{ marginTop: -1 }}>{body}</Surface> : <View style={{ borderBottomWidth: 1, borderBottomColor: p.line }}>{body}</View>}
    </Pressable>
  );
}

/** A ticked line: consent, settings switches, onboarding picks. */
export function CheckRow({ label, note, on, onPress, role = 'checkbox', style }: { label: string; note?: string; on: boolean; onPress: () => void; role?: 'checkbox' | 'switch'; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole={role} accessibilityState={{ checked: on }} accessibilityLabel={label + (note ? ', ' + note : '')}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 }, style]}>
      <Box on={on} />
      <View style={{ flex: 1 }}>
        <T w={600} size={note ? 17 : 15}>{label}</T>
        {note ? <T soft size={13} style={{ marginTop: 3 }}>{note}</T> : null}
      </View>
    </Pressable>
  );
}

export function Field({ label, style, error, prefix, right, ...rest }: TextInputProps & { label?: string; error?: boolean; prefix?: string; right?: ReactNode }) {
  const p = usePalette();
  return (
    <View>
      {label ? <T w={600} size={14} style={{ marginTop: 18, marginBottom: 8 }}>{label}</T> : null}
      <View style={{ justifyContent: 'center' }}>
        {prefix ? <T w={600} size={16} soft style={{ position: 'absolute', left: 14, zIndex: 1 }}>{prefix}</T> : null}
        <TextInput
          placeholderTextColor={p.soft}
          accessibilityLabel={label}
          keyboardAppearance={p.scheme}
          selectionColor={p.mark}
          {...rest}
          style={[{
            borderWidth: 1.5, borderColor: error ? p.danger : p.soft, borderRadius: 0,
            padding: 15, paddingLeft: prefix ? 32 : 15, paddingRight: right ? 74 : 15, color: p.text, fontFamily: fonts[600], fontSize: 16,
          }, style]}
        />
        {right ? <View style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}>{right}</View> : null}
      </View>
    </View>
  );
}

/** A large one-line text entry with only a rule under it, for names and reasons. */
export function LineInput({ size = 24, style, ...rest }: TextInputProps & { size?: number }) {
  const p = usePalette();
  return (
    <TextInput
      placeholderTextColor={p.soft}
      keyboardAppearance={p.scheme}
      selectionColor={p.mark}
      {...rest}
      style={[{ borderBottomWidth: 2, borderBottomColor: p.text, paddingVertical: 10, color: p.text, fontFamily: fonts[700], fontSize: size }, style]}
    />
  );
}

/** An aside: ruled above and below, no box. */
export function Note({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.line, paddingVertical: 16 }, style]}>{children}</View>;
}

/** One ruled line of a ledger: a name and a figure. */
export function LedgerRow({ label, value, note, last, soft }: { label: string; value: string; note?: string; last?: boolean; soft?: boolean }) {
  const p = usePalette();
  return (
    <View accessible accessibilityLabel={label + (note ? ', ' + note : '') + ', ' + value}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: p.line }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T w={600} size={16} soft={soft}>{label}</T>
        {note ? <T soft size={13} style={{ marginTop: 2 }}>{note}</T> : null}
      </View>
      <Num soft={soft}>{value}</Num>
    </View>
  );
}

/** Figures on the panel surface. */
export function Ledger({ rows, style }: { rows: [label: string, value: string][]; style?: StyleProp<ViewStyle> }) {
  return (
    <Surface kind="panel" style={[{ paddingVertical: 6 }, style]}>
      {rows.map(([label, value], i) => <LedgerRow key={label} label={label} value={value} last={i === rows.length - 1} />)}
    </Surface>
  );
}

/** A tappable setting: ruled line, value on the right. */
export function ListRow({ label, value, onPress, last, danger }: { label: string; value?: string; onPress?: () => void; last?: boolean; danger?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14, minHeight: 52,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: p.line, opacity: pressed ? 0.6 : 1,
      })}
    >
      <T w={600} size={16} danger={danger}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        {value !== undefined ? <T soft numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T> : null}
        {onPress ? <Chevron /> : null}
      </View>
    </Pressable>
  );
}

/** Status word beside a name (Skipped, Optional, Paused…). Always text, never colour alone. */
export function Tag({ label }: { label: string }) {
  const p = usePalette();
  return (
    <View style={{ borderWidth: 1, borderColor: p.soft, paddingVertical: 1, paddingHorizontal: 6 }}>
      <T w={600} size={12}>{label}</T>
    </View>
  );
}

export function Stepper({ value, onMinus, onPlus, minusLabel, plusLabel }: { value: string; onMinus: () => void; onPlus: () => void; minusLabel: string; plusLabel: string }) {
  const p = usePalette();
  const btn = (label: string, a11y: string, fn: () => void) => (
    <Pressable onPress={fn} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderWidth: 1.5, borderColor: p.soft, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? p.fill : 'transparent' })}>
      <T w={600} size={19}>{label}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {btn('−', minusLabel, onMinus)}
      <Num size={28} style={{ minWidth: 64, textAlign: 'center' }}>{value}</Num>
      {btn('+', plusLabel, onPlus)}
    </View>
  );
}

/** "or" between two ways of signing in. */
export function Divider() {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 22 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: p.line }} />
      <T soft size={13}>or</T>
      <View style={{ flex: 1, height: 1, backgroundColor: p.line }} />
    </View>
  );
}
