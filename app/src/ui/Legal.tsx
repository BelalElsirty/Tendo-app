import { router } from 'expo-router';
import { T } from './kit';

/** "By continuing, you agree to the Terms of Service and Privacy Policy." with tappable links. */
export function LegalLine({ extra }: { extra?: string }) {
  const link = (label: string, kind: 'terms' | 'privacy') => (
    <T size={13} link w={500} accessibilityRole="link" onPress={() => router.push({ pathname: '/legal', params: { kind } })}>{label}</T>
  );
  return (
    <T size={13} soft style={{ marginTop: 18, lineHeight: 20 }}>
      By continuing, you agree to the {link('Terms of Service', 'terms')} and {link('Privacy Policy', 'privacy')}.{extra ? ' ' + extra : ''}
    </T>
  );
}
