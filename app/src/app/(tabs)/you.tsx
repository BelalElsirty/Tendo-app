import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addDays, dayEndOffset, formatClock, isValidCustomDayEnd, tendoDate } from '../../domain/dates';
import { countWord, toneNote } from '../../domain/tone';
import { DAY_ENDS, THRESHOLDS, type DayEnd } from '../../domain/types';
import { useTendo } from '../../state/store';
import { useDayNumber, useTodayModel } from '../../state/todayModel';
import { Button, Chip, ChipRow, Field, Heading, Ledger, ListRow, Muted, OptionRow, Screen, T, TextLink, TopLine } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { ThemePicker } from '../../ui/ThemePicker';
import { toast } from '../../ui/Toast';

const TONES = ['Gentle', 'Balanced', 'Push me'] as const;

export default function You() {
  const st = useTendo();
  const m = useTodayModel();
  const dayNo = useDayNumber();
  const [sheet, setSheet] = useState<null | 'dayEnd' | 'dayEndConfirm' | 'delete'>(null);
  const [dayEnd, setDayEnd] = useState<DayEnd>(st.settings.dayEnd);
  const [custom, setCustom] = useState(st.settings.dayEndCustom);
  const [confirm, setConfirm] = useState('');
  const a = st.account;
  if (!a) return null;

  const week = Object.values(st.days).filter(d => d.date < m.today && d.date >= addDays(m.today, -7) && d.summary?.status === 'scored');
  const weekAvg = week.length ? Math.round(week.reduce((s, d) => s + (d.summary!.score ?? 0), 0) / week.length) : null;
  const active = st.commitments.filter(c => c.lifecycle === 'active').length;
  const dayEndLabel = st.settings.dayEnd === 'Custom' ? formatClock(st.settings.dayEndCustom) : st.settings.dayEnd;
  const customValid = isValidCustomDayEnd(custom);
  const newDayEndLabel = dayEnd === 'Custom' ? formatClock(custom) : dayEnd;
  function saveDayEnd() {
    st.updateSettings({ dayEnd, dayEndCustom: custom });
    setSheet(null);
    toast('Your day now ends at ' + newDayEndLabel + '.');
  }

  return (
    <Screen>
      <TopLine left="You" right={'Day ' + dayNo} />
      <T w={700} size={38} numberOfLines={1} accessibilityRole="header" style={{ marginTop: 22, lineHeight: 44 }}>{a.name || '@' + a.username}</T>
      <Pressable onPress={() => router.push('/username')} accessibilityRole="button" accessibilityLabel="Change username" hitSlop={10}
        style={{ flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
        <T soft>@{a.username}</T>
        <T link>Edit</T>
      </Pressable>
      <Ledger style={{ marginTop: 22 }} rows={[
        ['This week', weekAvg === null ? '—' : weekAvg + '%'],
        ['Current streak', String(m.streak.current)],
        ['Best streak', String(m.streak.best)],
      ]} />

      <Heading>Your day</Heading>
      <ListRow label="Day ends at" value={dayEndLabel} onPress={() => { setDayEnd(st.settings.dayEnd); setCustom(st.settings.dayEndCustom); setSheet('dayEnd'); }} />
      <ListRow label="Commitments" value={active + ' active'} onPress={() => router.push('/today/manage')} last />

      <Heading>A successful day is</Heading>
      <ChipRow>{THRESHOLDS.map(t => <Chip key={t} label={t + '%'} active={st.settings.threshold === t} onPress={() => st.updateSettings({ threshold: t })} style={{ flex: 1, alignItems: 'center' }} />)}</ChipRow>
      <Muted style={{ marginTop: 10 }}>Days at or above this keep your streak going. Nothing rolls over at midnight: your day closes when you say it does.</Muted>

      <Heading>Colours</Heading>
      <ThemePicker />

      <Heading>Tendo tone</Heading>
      <ChipRow>
        {TONES.map(t => <Chip key={t} label={t} compact active={st.settings.tone === t} onPress={() => st.updateSettings({ tone: t })} style={{ flex: 1, alignItems: 'center' }} />)}
      </ChipRow>
      <Muted style={{ marginTop: 10 }}>{toneNote(st.settings.tone, m.day?.mood ?? null)}</Muted>

      <Heading>Account</Heading>
      <ListRow label="Email" value={a.email || 'Signed in with ' + (a.provider === 'apple' ? 'Apple' : 'Google')} />
      <ListRow label="Privacy Policy" onPress={() => router.push({ pathname: '/legal', params: { kind: 'privacy' } })} />
      <ListRow label="Terms of Service" onPress={() => router.push({ pathname: '/legal', params: { kind: 'terms' } })} />
      <ListRow label="About Tendo" value={'Version ' + (Constants.expoConfig?.version ?? '1.0.0')} last />
      <Button label="Sign out" kind="outline" small style={{ marginTop: 18 }} onPress={async () => {
        try {
          await st.signOut();
          router.replace('/welcome');
        } catch {
          toast('Couldn’t save your data before signing out, so you’re still signed in. Try again.');
        }
      }} />
      <View style={{ marginTop: 18 }}>
        <ListRow label="Delete account" danger onPress={() => { setConfirm(''); setSheet('delete'); }} last />
        <Muted>Removes your account and everything in it. Asks first.</Muted>
      </View>

      <Sheet visible={sheet === 'dayEnd'} onClose={() => setSheet(null)} title="When does your day end?">
        <T soft style={{ marginTop: 8, lineHeight: 20 }}>Applies from today. Days already closed stay as they were.</T>
        <View style={{ marginTop: 12 }}>
          {DAY_ENDS.map(d => <OptionRow key={d} label={d} on={dayEnd === d} onPress={() => setDayEnd(d)} />)}
        </View>
        {dayEnd === 'Custom' ? (
          <Field value={custom} onChangeText={t => setCustom(t.replace(/[^\d:]/g, '').slice(0, 5))} placeholder="00:30" accessibilityLabel="Custom day end, 24-hour"
            error={!customValid} style={{ marginTop: 14 }} />
        ) : null}
        {dayEnd === 'Custom' ? <Muted style={{ marginTop: 6 }}>24-hour time between 21:00 and 05:59.</Muted> : null}
        <Button label="Save" disabled={dayEnd === 'Custom' && !customValid} style={{ marginTop: 18 }} onPress={() => {
          // An earlier day end that has already passed tonight would close today on the spot. Say so first.
          if (tendoDate(new Date(), dayEndOffset(dayEnd, custom)) > st.today) setSheet('dayEndConfirm');
          else saveDayEnd();
        }} />
      </Sheet>

      <Sheet visible={sheet === 'dayEndConfirm'} onClose={() => setSheet('dayEnd')} title={'It’s already past ' + newDayEndLabel + '.'}>
        <T soft style={{ marginTop: 10, lineHeight: 20 }}>
          Saving closes today now. {m.left ? countWord(m.left) + ' unfinished ' + (m.left === 1 ? 'commitment counts' : 'commitments count') + ' as missed.' : 'Everything due today is done.'} This can’t be undone.
        </T>
        <Button label="Save and close today" kind="danger" style={{ marginTop: 18 }} onPress={saveDayEnd} />
        <TextLink label="Keep my current day end" center onPress={() => setSheet(null)} style={{ marginTop: 10 }} />
      </Sheet>

      <Sheet visible={sheet === 'delete'} onClose={() => setSheet(null)} title="Delete your account?">
        <T soft style={{ marginTop: 10, lineHeight: 20 }}>
          This permanently removes your Tendo account, your commitments, your history, your mood check-ins and your settings. It cannot be undone.
        </T>
        <T soft style={{ marginTop: 8, lineHeight: 20 }}>Type DELETE to confirm.</T>
        <Field value={confirm} onChangeText={setConfirm} placeholder="DELETE" autoCapitalize="characters" accessibilityLabel="Type DELETE to confirm"
          style={{ marginTop: 14 }} />
        <Button label="Delete account" kind="danger" disabled={confirm.trim().toUpperCase() !== 'DELETE'} style={{ marginTop: 16 }}
          onPress={async () => {
            setSheet(null);
            try {
              await st.deleteAccount();
              router.replace('/welcome');
              toast('Account deleted.');
            } catch {
              toast('Couldn’t delete the account. Nothing was removed. Try again.');
            }
          }} />
        <TextLink label="Cancel" center onPress={() => setSheet(null)} style={{ marginTop: 10 }} />
      </Sheet>
    </Screen>
  );
}

