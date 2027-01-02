import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { isValidCustomDayEnd } from '../domain/dates';
import { INTENT_CHIPS, STARTERS } from '../domain/library';
import { DAY_ENDS, THRESHOLDS, type DayEnd, type Threshold } from '../domain/types';
import { REMINDERS_AVAILABLE, requestNotificationPermission } from '../services/notifications';
import { useTendo, type CommitmentDraft } from '../state/store';
import { usePalette } from '../theme/useTheme';
import { Body, Button, CheckRow, Chip, ChipRow, Display, Field, Heading, Muted, OptionRow, Screen, Spacer, Surface, T, TextLink, TopLine } from '../ui/kit';
import { Sheet } from '../ui/Sheet';

const DAY_END_NOTES: Record<DayEnd, string> = {
  '11:00 PM': 'For early sleepers.',
  Midnight: 'Clean cut. Classic.',
  '1:00 AM': 'A little slack after a late night.',
  '2:00 AM': 'For late evenings.',
  '3:00 AM': 'For night owls.',
  Custom: 'Pick your own time.',
};

export default function Onboarding() {
  const reduce = useReducedMotion();
  const completeOnboarding = useTendo(s => s.completeOnboarding);
  const updateSettings = useTendo(s => s.updateSettings);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [intent, setIntent] = useState('');
  const [picked, setPicked] = useState<Record<string, boolean>>(() => Object.fromEntries(STARTERS.map(s => [s.key, s.pickedByDefault])));
  const [dayEnd, setDayEnd] = useState<DayEnd>('Midnight');
  const [custom, setCustom] = useState('00:30');
  const [threshold, setThreshold] = useState<Threshold>(80);
  const [askNotif, setAskNotif] = useState(false);

  const nPicked = STARTERS.filter(s => picked[s.key]).length;
  const customValid = isValidCustomDayEnd(custom);

  /** `granted` is null when Tendo didn't ask (reminders not available yet). */
  function finish(granted: boolean | null) {
    const drafts: CommitmentDraft[] = STARTERS.filter(s => picked[s.key]).map(s => ({
      name: s.name, category: s.category, track: 'simple', target: null, unit: null, pattern: s.pattern,
      startDate: '', endDate: null, timeOfDay: s.timeOfDay, why: '',
    }));
    completeOnboarding({ commitments: drafts, dayEnd, dayEndCustom: custom, threshold });
    if (granted !== null) updateSettings({ notificationsAsked: true, notificationsGranted: granted });
    setAskNotif(false);
    router.replace('/checkin');
  }

  const enter = reduce ? undefined : FadeInDown.duration(350);

  return (
    <Screen>
      {step === 1 && (
        <Animated.View entering={enter} style={{ flex: 1 }}>
          <TopLine left="Tendo" right="Step 1 of 3" />
          <Display size={38} style={{ marginTop: 26 }}>What are you trying to build?</Display>
          <Body style={{ marginTop: 14, maxWidth: 300 }}>Say it plainly. Tendo turns it into a handful of daily commitments you can actually keep.</Body>
          <Field value={intent} onChangeText={setIntent} placeholder="Discipline in the morning" accessibilityLabel="What are you trying to build?" style={{ marginTop: 26 }} />
          <ChipRow style={{ marginTop: 14 }}>
            {INTENT_CHIPS.map(c => <Chip key={c} label={c} compact active={intent === c} onPress={() => setIntent(c)} />)}
          </ChipRow>
          <Spacer flex h={24} />
          <Button label="Continue" onPress={() => setStep(2)} />
        </Animated.View>
      )}

      {step === 2 && (
        <Animated.View entering={enter} style={{ flex: 1 }}>
          <TopLine left={intent.trim() || 'Discipline in the morning'} right="Step 2 of 3" />
          <Display size={38} style={{ marginTop: 26 }}>Start with these.</Display>
          <Body style={{ marginTop: 12, maxWidth: 310 }}>Drop anything that isn't yours. You can add more once these hold.</Body>
          <Surface kind="panel" style={{ marginTop: 22 }}>
            {STARTERS.map((s, i) => (
              <View key={s.key}>
                {i > 0 ? <Rule /> : null}
                <CheckRow label={s.name} note={s.meta} on={!!picked[s.key]} onPress={() => setPicked(x => ({ ...x, [s.key]: !x[s.key] }))} style={{ paddingVertical: 13 }} />
              </View>
            ))}
          </Surface>
          <Spacer flex h={24} />
          <Button label={nPicked === 0 ? 'Pick at least one' : 'Continue with ' + nPicked} disabled={nPicked === 0} onPress={() => setStep(3)} />
          <TextLink label="Back" center onPress={() => setStep(1)} />
        </Animated.View>
      )}

      {step === 3 && (
        <Animated.View entering={enter} style={{ flex: 1 }}>
          <TopLine left="Tendo" right="Step 3 of 3" />
          <Display size={38} style={{ marginTop: 26 }}>When does your day end?</Display>
          <Body style={{ marginTop: 12, maxWidth: 310 }}>Not everyone's day ends at midnight. Tendo closes the books when you say so.</Body>
          <View style={{ marginTop: 18 }}>
            {DAY_ENDS.map(d => <OptionRow key={d} label={d} note={DAY_END_NOTES[d]} on={dayEnd === d} onPress={() => setDayEnd(d)} />)}
          </View>
          {dayEnd === 'Custom' ? (
            <>
              <Field value={custom} onChangeText={t => setCustom(t.replace(/[^\d:]/g, '').slice(0, 5))} placeholder="00:30" accessibilityLabel="Custom day end time, 24-hour"
                keyboardType="numbers-and-punctuation" error={!customValid} style={{ marginTop: 10 }} />
              <Muted style={{ marginTop: 6 }}>24-hour time between 21:00 and 05:59. Before 06:00 counts as after midnight.</Muted>
            </>
          ) : null}
          <Heading>A successful day is</Heading>
          <ChipRow>
            {THRESHOLDS.map(t => <Chip key={t} label={t + '%'} active={threshold === t} onPress={() => setThreshold(t)} />)}
          </ChipRow>
          <Muted style={{ marginTop: 8 }}>Days at or above this keep your streak going.</Muted>
          <Spacer flex h={24} />
          <Button label="Start day 1" disabled={dayEnd === 'Custom' && !customValid} onPress={() => (REMINDERS_AVAILABLE ? setAskNotif(true) : finish(null))} />
          <Muted style={{ textAlign: 'center', marginTop: 14 }}>Your score starts once you have five days behind you.</Muted>
        </Animated.View>
      )}

      <Sheet visible={askNotif} onClose={() => finish(false)} dismissable={false} label="Allow notifications">
        <T w={700} size={24} accessibilityRole="header">Allow notifications?</T>
        <T size={14} style={{ marginTop: 10, lineHeight: 22 }}>Tendo can remind you about commitments and your weekly review. Nothing else.</T>
        <Muted size={14} style={{ marginTop: 10 }}>Your phone will ask next. You can change this any time in Notifications.</Muted>
        <Button label="Continue" style={{ marginTop: 20 }} onPress={async () => finish(await requestNotificationPermission())} />
        <Button label="Not now" kind="outline" small style={{ marginTop: 10 }} onPress={() => finish(false)} />
      </Sheet>
    </Screen>
  );
}

function Rule() {
  const p = usePalette();
  return <View style={{ height: 1, backgroundColor: p.line }} />;
}
