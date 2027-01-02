import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Num, Screen, T } from '../ui/kit';
import { LegalLine } from '../ui/Legal';
import { Logo } from '../ui/Logo';

export default function Welcome() {
  return (
    <Screen scroll={false}>
      <Logo size={88} />
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: 34 }}>
        <Num size={104} style={{ lineHeight: 110, marginLeft: -3 }}>Tendo</Num>
        <T w={700} size={24} style={{ marginTop: 2 }}>keep your way</T>
        <T soft size={17} style={{ marginTop: 16, lineHeight: 25, maxWidth: 320 }}>
          Daily commitments, one honest number, and people who'll notice.
        </T>
      </View>
      <Button label="Create an account" onPress={() => router.push('/register')} />
      <Button label="I already have an account" kind="outline" style={{ marginTop: 10 }} onPress={() => router.push('/login')} />
      <LegalLine />
    </Screen>
  );
}
