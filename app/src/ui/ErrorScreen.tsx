import { type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { reportError } from '../services/crash';
import { hasFailedLoad, startFreshAfterFailedLoad, useTendo } from '../state/store';
import { palettes, radius } from '../theme/tokens';

/**
 * Fallback for a screen that threw while rendering. Kept free of the kit and custom fonts:
 * it may render before fonts load, or because something in them is what failed.
 * Nothing is reset or deleted; the user's data stays on the device.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const p = palettes[useTendo(s => s.settings?.theme)] ?? palettes.warm;
  useEffect(() => { reportError(error, { boundary: 'screen' }); }, [error]);
  // Only when saved data couldn't be loaded: "Try again" can't help, so offer a way out that keeps a backup.
  const canStartFresh = hasFailedLoad();
  const [confirming, setConfirming] = useState(false);
  const [fresh, setFresh] = useState<'idle' | 'busy' | 'failed'>('idle');
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, justifyContent: 'center', paddingHorizontal: 28 }} accessibilityRole="alert">
      <Text style={{ color: p.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.6 }}>Something went wrong</Text>
      <Text style={{ color: p.secondary, fontSize: 15, lineHeight: 22, marginTop: 10 }}>
        This screen couldn't load. Your commitments and history are safe on this device.
      </Text>
      {__DEV__ ? <Text style={{ color: p.muted, fontSize: 12.5, marginTop: 14 }} selectable>{error.message}</Text> : null}
      <Pressable
        onPress={retry}
        accessibilityRole="button"
        style={({ pressed }) => ({
          backgroundColor: p.olive, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center',
          marginTop: 28, minHeight: 44, opacity: pressed ? 0.85 : 1,
        })}
      >
        <Text style={{ color: p.onOlive, fontSize: 16, fontWeight: '600' }}>Try again</Text>
      </Pressable>
      {canStartFresh ? (
        <>
          {confirming ? (
            <Text style={{ color: p.secondary, fontSize: 14, lineHeight: 21, marginTop: 22 }}>
              Tendo will start empty on this device. Your saved data stays in a backup on the phone, and a later
              update can bring it back. {fresh === 'failed' ? 'The backup couldn’t be saved, so nothing was changed.' : ''}
            </Text>
          ) : null}
          <Pressable
            disabled={fresh === 'busy'}
            onPress={async () => {
              if (!confirming) return setConfirming(true);
              setFresh('busy');
              try {
                await startFreshAfterFailedLoad();
                retry();
              } catch {
                setFresh('failed');
              }
            }}
            accessibilityRole="button"
            style={{ borderWidth: 1, borderColor: p.border, borderRadius: radius.md, paddingVertical: 15, alignItems: 'center', marginTop: 12, minHeight: 44 }}
          >
            <Text style={{ color: p.text, fontSize: 15 }}>{confirming ? 'Start fresh, keep a backup' : 'Start fresh'}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
