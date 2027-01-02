import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { closeDays, rewindDays } from '../domain/close';
import { addDays, dayEndOffset, tendoDate, toKey } from '../domain/dates';
import { emptyDay, entryOf, summaryWithout } from '../domain/score';
import { currentSchedule, isWeekly } from '../domain/schedule';
import type {
  Category, Commitment, DateKey, DayEnd, DayRecord, Entry, Mood, SchedulePattern, Threshold, TimeOfDay, Tone, TrackType,
} from '../domain/types';
import type { Provider } from '../services/auth';
import { reportError } from '../services/crash';
import { newId } from '../services/ids';
import type { ThemeName } from '../theme/tokens';
import { mergePersisted, migrate, STORE_VERSION } from './migrations';

const STORE_KEY = 'tendo-v1';

// A failed hydration never finishes, so the root layout listens for it instead of waiting forever.
let hydrationError: unknown = null;
const hydrationErrorListeners = new Set<(e: unknown) => void>();
/** Saved data that couldn't be upgraded, kept so the user can start fresh without losing it. */
let failedLoad: { from: number; persisted: unknown } | null = null;

export const hasFailedLoad = () => failedLoad !== null;

/**
 * The way out when saved data can't be loaded. The original is written to its backup key, and this
 * waits for that write, before the store is cleared and reloaded. A fixed build can restore it later.
 */
export async function startFreshAfterFailedLoad(): Promise<void> {
  if (!failedLoad) return;
  await AsyncStorage.setItem(`${STORE_KEY}.backup-v${failedLoad.from}`, JSON.stringify(failedLoad.persisted));
  await AsyncStorage.removeItem(STORE_KEY);
  failedLoad = null;
  hydrationError = null;
  await useTendo.persist.rehydrate();
}

export function onHydrationError(cb: (e: unknown) => void): () => void {
  if (hydrationError) cb(hydrationError);
  hydrationErrorListeners.add(cb);
  return () => { hydrationErrorListeners.delete(cb); };
}

/** Where the user is in the account lifecycle; the root layout routes on this. */
export type Stage = 'signedOut' | 'verify' | 'username' | 'onboarding' | 'ready';

export interface Account {
  name: string;
  username: string;
  email: string;
  provider: Provider;
  ageConfirmed: boolean;
  /** "Stay signed in" from the sign-in screen. Off: the next launch signs out. Missing on older saves: on. */
  staySignedIn?: boolean;
  usernameChangedOn: DateKey | null;
  startedOn: DateKey;
}

export interface Settings {
  dayEnd: DayEnd;
  dayEndCustom: string;
  threshold: Threshold;
  theme: ThemeName;
  /** Black background behind the dark themes. Ignored by the light one. */
  pureBlack: boolean;
  tone: Tone;
  notificationsAsked: boolean;
  notificationsGranted: boolean;
  manyDismissed: boolean;
  heavyDismissedOn: DateKey | null;
}

export interface CommitmentDraft {
  name: string;
  category: Category;
  track: TrackType;
  target: number | null;
  unit: string | null;
  pattern: SchedulePattern;
  startDate: DateKey;
  endDate: DateKey | null;
  timeOfDay: TimeOfDay;
  why: string;
}

interface Data {
  stage: Stage;
  account: Account | null;
  pendingEmail: string;
  settings: Settings;
  commitments: Commitment[];
  days: Record<DateKey, DayRecord>;
  today: DateKey;
  /**
   * The last time the Tendo day moved forward: the day it left and the moment it happened. If the
   * clock later reads earlier than that moment, the move was a clock error and is undone.
   */
  lastAdvance: { from: DateKey; at: number } | null;
}

interface Actions {
  /** Recomputes the Tendo date and closes any finished days. Safe to call often. */
  rollover(now?: Date): void;

  /**
   * Starts a new account. If this device already holds saved data for the same sign-in, that data
   * is restored instead and `'existing'` is returned (with real auth, the server would refuse the
   * duplicate and send the user to sign in).
   */
  startRegistration(input: { name: string; username: string; email: string; provider: Provider; ageConfirmed: boolean }): Promise<'new' | 'existing'>;
  confirmEmail(): void;
  /** Switches to the account that signed in, restoring its saved data if this device has any. */
  signedIn(input: { email: string; name: string; provider: Provider; staySignedIn?: boolean }): Promise<void>;
  /** Runs once per launch: signs out an account that chose not to stay signed in. */
  onLaunch(): Promise<void>;
  setUsername(username: string, ageConfirmed?: boolean): void;
  completeOnboarding(input: { commitments: CommitmentDraft[]; dayEnd: DayEnd; dayEndCustom: string; threshold: Threshold }): void;
  /** Saves the account's data under its own key, then clears the store. Rejects (changing nothing) if the save fails. */
  signOut(): Promise<void>;
  /** Removes the account's data from this device, saved copy included. */
  deleteAccount(): Promise<void>;

  setMood(mood: Mood | null): void;
  finishCheckin(priorityId: string | null): void;
  setPriority(id: string | null): void;
  setDone(id: string, done: boolean): void;
  setSkipped(id: string, skipped: boolean): void;
  setOptional(id: string, optional: boolean): void;
  setProgress(id: string, value: number): void;

  addCommitment(d: CommitmentDraft): string;
  updateCommitment(id: string, d: CommitmentDraft): void;
  pause(id: string, until: DateKey | null): void;
  resume(id: string): void;
  archive(id: string): void;
  restore(id: string): void;
  remove(id: string): void;

  updateSettings(patch: Partial<Settings>): void;
}

export type TendoState = Data & Actions;

export const DEFAULT_SETTINGS: Settings = {
  dayEnd: 'Midnight', dayEndCustom: '00:30', threshold: 80, theme: 'teal', pureBlack: false, tone: 'Balanced',
  notificationsAsked: false, notificationsGranted: false, manyDismissed: false, heavyDismissedOn: null,
};

const initial = (): Data => ({
  stage: 'signedOut', account: null, pendingEmail: '', settings: DEFAULT_SETTINGS,
  commitments: [], days: {}, today: toKey(new Date()), lastAdvance: null,
});

// ── One store, many accounts ─────────────────────────────────────────────────
// The persisted store only ever holds the signed-in account. Signing out "parks" that account's data
// under a key of its own and clears the store; signing in as that account restores it. So the next
// person on the device starts empty, and a mistyped email can't erase anyone's history.
// Phase 2 keys parked data by the server's user id instead.

/** Identifies an account on this device. Case and surrounding spaces in the email don't matter. */
export function accountKey(a: { email: string; provider: Provider }): string {
  return a.provider + ':' + a.email.trim().toLowerCase();
}

export const parkedKey = (key: string) => STORE_KEY + ':account:' + key;

type Snapshot = Pick<Data, 'stage' | 'account' | 'pendingEmail' | 'settings' | 'commitments' | 'days' | 'today' | 'lastAdvance'>;

/** The persisted slice of the store, shared by `persist` and parking so both save the same shape. */
const snapshot = (s: Data): Snapshot => ({
  stage: s.stage, account: s.account, pendingEmail: s.pendingEmail, settings: s.settings,
  commitments: s.commitments, days: s.days, today: s.today, lastAdvance: s.lastAdvance,
});

/** Nothing is parked before onboarding: an unverified or half-set-up account has no data to lose. */
const hasData = (s: Data) => s.commitments.length > 0 || Object.keys(s.days).length > 0;

/** Where a restored account resumes. */
const stageFor = (d: Data): Stage => (!d.account?.username ? 'username' : d.commitments.length ? 'ready' : 'onboarding');


function fromDraft(d: CommitmentDraft, today: DateKey, order: number): Commitment {
  return {
    id: newId(), name: d.name.trim(), category: d.category, track: d.track,
    target: d.track === 'simple' ? null : d.target, unit: d.unit,
    schedules: [{ pattern: d.pattern, effectiveFrom: today, startDate: d.startDate, endDate: d.endDate }],
    timeOfDay: d.timeOfDay, why: d.why.trim() || null, lifecycle: 'active', pausedUntil: null,
    createdOn: today, order, weight: 1, firstRecordOn: null,
  };
}

const samePattern = (a: SchedulePattern, b: SchedulePattern) => JSON.stringify(a) === JSON.stringify(b);

export const useTendo = create<TendoState>()(
  persist(
    (set, get) => {
      const patchEntry = (id: string, patch: (e: Entry, c: Commitment | undefined) => Partial<Entry>) => set(s => {
        const day = s.days[s.today] ?? emptyDay(s.today);
        const c = s.commitments.find(x => x.id === id);
        const next = { ...entryOf(day, id), ...patch(entryOf(day, id), c) };
        const records = next.state === 'done' || next.progress > 0;
        return {
          days: { ...s.days, [s.today]: { ...day, entries: { ...day.entries, [id]: next } } },
          commitments: records && c && !c.firstRecordOn
            ? s.commitments.map(x => (x.id === id ? { ...x, firstRecordOn: s.today } : x))
            : s.commitments,
        };
      });
      /** Saves the current account's data under its own key. Throws if the save fails, so callers stop. */
      const park = async () => {
        const s = get();
        if (!s.account || !hasData(s)) return;
        await AsyncStorage.setItem(parkedKey(accountKey(s.account)), JSON.stringify({ state: snapshot(s), version: STORE_VERSION }));
      };
      /**
       * An account's parked data, upgraded to this build's shape, or null if there is none. The parked
       * copy is kept (the next sign-out overwrites it) so a failed write of the live store can't lose it.
       */
      const unpark = async (key: string): Promise<Data | null> => {
        const raw = await AsyncStorage.getItem(parkedKey(key));
        if (!raw) return null;
        const { state, version } = JSON.parse(raw) as { state: unknown; version?: number };
        return mergePersisted(migrate(state, version ?? 0), initial()) as Data;
      };
      const patchDay = (patch: Partial<DayRecord>) => set(s => ({
        days: { ...s.days, [s.today]: { ...(s.days[s.today] ?? emptyDay(s.today)), ...patch } },
      }));
      const patchCommitment = (id: string, patch: Partial<Commitment>) => set(s => ({
        commitments: s.commitments.map(c => (c.id === id ? { ...c, ...patch } : c)),
      }));

      return {
        ...initial(),

        rollover(now = new Date()) {
          const s = get();
          const today = tendoDate(now, dayEndOffset(s.settings.dayEnd, s.settings.dayEndCustom));
          if (!s.account || s.stage !== 'ready') {
            if (today !== s.today) set({ today });
            return;
          }
          // A real absence never makes the clock read earlier than it did; a corrected clock does.
          // Travel changes the wall clock, not the instant, so it never triggers this.
          const adv = s.lastAdvance;
          if (adv && now.getTime() < adv.at && today < s.today) {
            const back = today > adv.from ? today : adv.from;
            const res = rewindDays(s.commitments, s.days, s.today, back);
            set({ today: back, commitments: res.commitments, days: res.days, lastAdvance: null });
            reportError(new Error('Clock moved back; undid a day advance'), { stage: 'clock-rewind' });
            return;
          }
          // Otherwise days only move forward: a timezone change never reopens a closed day.
          const effective = today > s.today ? today : s.today;
          const res = closeDays({
            commitments: s.commitments, days: s.days, since: s.account.startedOn, today: effective, threshold: s.settings.threshold,
          });
          if (res.closed.length || effective !== s.today) {
            set({
              today: effective, commitments: res.commitments, days: res.days,
              lastAdvance: effective !== s.today ? { from: s.today, at: now.getTime() } : s.lastAdvance,
            });
          }
          // Paused-until dates reactivate on their morning.
          const due = get().commitments.filter(c => c.lifecycle === 'paused' && c.pausedUntil && c.pausedUntil <= effective);
          if (due.length) set(st => ({ commitments: st.commitments.map(c => (due.includes(c) ? { ...c, lifecycle: 'active', pausedUntil: null } : c)) }));
        },

        async startRegistration({ name, username, email, provider, ageConfirmed }) {
          await park();
          const saved = await unpark(accountKey({ email, provider }));
          if (saved) {
            set({ ...saved, stage: stageFor(saved) });
            get().rollover();
            return 'existing';
          }
          set({
            ...initial(),
            stage: provider === 'email' ? 'verify' : 'username',
            pendingEmail: email,
            account: { name, username, email, provider, ageConfirmed, usernameChangedOn: null, startedOn: get().today },
          });
          return 'new';
        },
        confirmEmail() {
          set(s => ({ stage: s.account?.username ? 'onboarding' : 'username' }));
        },
        async signedIn({ email, name, provider, staySignedIn = true }) {
          const key = accountKey({ email, provider });
          const s = get();
          if (s.account && accountKey(s.account) === key) {
            set({ stage: stageFor(s), account: { ...s.account, staySignedIn } });
            return;
          }
          // Whoever was here before (for example data left signed-out by an earlier build) is parked first.
          await park();
          const saved = await unpark(key);
          if (saved) {
            set({ ...saved, stage: stageFor(saved), account: saved.account && { ...saved.account, staySignedIn } });
            get().rollover();
            return;
          }
          set({
            ...initial(),
            stage: 'username',
            account: { name, username: '', email, provider, ageConfirmed: false, usernameChangedOn: null, startedOn: get().today, staySignedIn },
          });
        },
        setUsername(username, ageConfirmed) {
          set(s => {
            if (!s.account) return {};
            const editing = s.stage === 'ready';
            return {
              account: {
                ...s.account, username,
                ageConfirmed: ageConfirmed ?? s.account.ageConfirmed,
                usernameChangedOn: editing ? s.today : s.account.usernameChangedOn,
              },
              stage: editing ? 'ready' : 'onboarding',
            };
          });
        },
        completeOnboarding({ commitments, dayEnd, dayEndCustom, threshold }) {
          set(s => {
            const today = tendoDate(new Date(), dayEndOffset(dayEnd, dayEndCustom));
            return {
              stage: 'ready',
              today,
              account: s.account ? { ...s.account, startedOn: today } : s.account,
              settings: { ...s.settings, dayEnd, dayEndCustom, threshold },
              commitments: commitments.map((d, i) => fromDraft({ ...d, startDate: today }, today, i)),
            };
          });
        },
        async onLaunch() {
          const s = get();
          if (s.stage !== 'signedOut' && s.account?.staySignedIn === false) await get().signOut();
        },
        async signOut() {
          await park();
          set(initial());
        },
        async deleteAccount() {
          const a = get().account;
          // Remove the parked copy first: if that fails, nothing has been deleted and the user is told.
          if (a) await AsyncStorage.removeItem(parkedKey(accountKey(a)));
          set(initial());
        },

        setMood(mood) {
          const day = get().days[get().today];
          patchDay({ mood, moodEdited: !!day?.mood && day.mood !== mood ? true : day?.moodEdited ?? false });
        },
        finishCheckin(priorityId) {
          patchDay({ checkinDone: true, priorityId });
        },
        setPriority(priorityId) {
          patchDay({ priorityId });
        },
        setDone(id, done) {
          patchEntry(id, (e, c) => ({
            state: done ? 'done' : 'pending',
            // Undoing a measured item clears the logged amount so the score drops back honestly.
            progress: done ? (c?.target && !isWeekly(c, get().today) ? Math.max(e.progress, c.target) : e.progress) : 0,
          }));
        },
        setSkipped(id, skipped) {
          patchEntry(id, () => ({ state: skipped ? 'skipped' : 'pending' }));
        },
        setOptional(id, optional) {
          patchEntry(id, () => ({ optional }));
        },
        setProgress(id, value) {
          patchEntry(id, (_e, c) => {
            const v = Math.max(0, value);
            return { progress: v, state: c?.target && v >= c.target ? 'done' : 'pending' };
          });
        },

        addCommitment(d) {
          const s = get();
          const c = fromDraft(d, s.today, Math.max(0, ...s.commitments.map(x => x.order)) + 1);
          set({ commitments: [...s.commitments, c] });
          return c.id;
        },
        updateCommitment(id, d) {
          const s = get();
          const c = s.commitments.find(x => x.id === id);
          if (!c) return;
          const cur = currentSchedule(c);
          const scheduleChanged = !samePattern(cur.pattern, d.pattern) || cur.startDate !== d.startDate || cur.endDate !== d.endDate;
          // Schedule edits start a new version today; earlier days keep theirs.
          const schedules = !scheduleChanged ? c.schedules
            : cur.effectiveFrom === s.today
              ? [...c.schedules.slice(0, -1), { ...cur, pattern: d.pattern, startDate: d.startDate, endDate: d.endDate }]
              : [...c.schedules, { pattern: d.pattern, effectiveFrom: s.today, startDate: d.startDate, endDate: d.endDate }];
          const typeLocked = !!c.firstRecordOn;
          patchCommitment(id, {
            name: d.name.trim(), category: d.category, timeOfDay: d.timeOfDay, why: d.why.trim() || null, schedules,
            // Only the tracking type locks after the first record (PRD §12). Target and unit stay editable:
            // closed days froze their credit at close, so changing them never rewrites history.
            ...(typeLocked
              ? { target: c.track === 'simple' ? null : d.target, unit: c.track === 'amount' ? d.unit : c.unit }
              : { track: d.track, target: d.track === 'simple' ? null : d.target, unit: d.unit }),
          });
        },
        pause(id, until) {
          patchCommitment(id, { lifecycle: 'paused', pausedUntil: until });
          set(s => (s.days[s.today]?.priorityId === id ? { days: { ...s.days, [s.today]: { ...s.days[s.today], priorityId: null } } } : {}));
        },
        resume(id) {
          patchCommitment(id, { lifecycle: 'active', pausedUntil: null });
        },
        archive(id) {
          patchCommitment(id, { lifecycle: 'archived', pausedUntil: null });
        },
        restore(id) {
          patchCommitment(id, { lifecycle: 'active' });
        },
        remove(id) {
          set(s => {
            const days: Record<DateKey, DayRecord> = {};
            for (const [k, d] of Object.entries(s.days)) {
              const { [id]: _drop, ...entries } = d.entries;
              days[k] = {
                ...d, entries,
                priorityId: d.priorityId === id ? null : d.priorityId,
                // Permanent delete removes the commitment from history too (confirmed by the user first).
                summary: d.summary ? summaryWithout(d.summary, id, s.settings.threshold) : null,
              };
            }
            return { commitments: s.commitments.filter(c => c.id !== id), days };
          });
        },

        updateSettings(patch) {
          set(s => ({ settings: { ...s.settings, ...patch } }));
          if ('dayEnd' in patch || 'dayEndCustom' in patch) get().rollover();
        },
      };
    },
    {
      name: STORE_KEY,
      version: STORE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persisted, from) => {
        try {
          return migrate(persisted, from) as unknown as TendoState;
        } catch (e) {
          failedLoad = { from, persisted };
          // Keep the original so a fixed build can recover it, rather than letting the fresh state overwrite it.
          void AsyncStorage.setItem(`${STORE_KEY}.backup-v${from}`, JSON.stringify(persisted)).catch(() => {});
          reportError(e, { stage: 'store-migrate', from: String(from) });
          throw e;
        }
      },
      merge: mergePersisted,
      onRehydrateStorage: () => (_s, error) => {
        if (!error) return;
        hydrationError = error;
        hydrationErrorListeners.forEach(cb => cb(error));
      },
      partialize: (s: TendoState) => snapshot(s),
    },
  ),
);

export const yesterdayOf = (k: DateKey) => addDays(k, -1);
