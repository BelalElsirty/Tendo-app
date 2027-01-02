# Tendo — Technical Architecture

Source of truth for product behaviour: `project/uploads/prd-v1.1.txt` (PRD v1.1, Engineering Ready) and the approved prototype `project/Tendo.dc.html`. Where they disagree, PRD v1.1 wins.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| App | Expo SDK 58, React Native 0.88, TypeScript (strict) | One codebase for iOS and Android (PRD platforms). Runs in Expo Go during development; EAS builds for the stores. |
| Navigation | Expo Router 58 (`src/app/`), `Stack.Protected` guards per account stage | File-based routes, typed links, deep links (`tendo://`). |
| State | Zustand + `persist` → AsyncStorage | Small, synchronous, offline-first. Local state is the source of truth on the device; sync reconciles later. |
| Animation | Reanimated 4 (hold sweep, score bar, row reordering) | UI-thread animation; honours Reduce Motion via `useReducedMotion`. |
| Graphics | react-native-svg | Logo, ticks and chevrons. |
| Type | Archivo 500/600/700 and Archivo Narrow 700 via `@expo-google-fonts` | Supersedes PRD decision 44; see the 2027-01-02 visual redesign spec. |
| Backend (Phase 2) | Supabase: Postgres + Auth + Row-Level Security + Edge Functions | Postgres fits the relational group/score model; RLS enforces privacy rules in the database, not just the client. |
| Purchases (Phase 4) | RevenueCat over StoreKit / Play Billing | Restore, entitlements, grace handling, platform copy. |
| Notifications (Phase 3) | expo-notifications (local reminders) + Expo push for social | Explainer before the OS prompt (PRD §25). |

## Layout

```
app/
  src/
    domain/        Pure TypeScript rules. No React, no storage. Unit-tested.
      types.ts       Commitment, ScheduleVersion, Entry, DayRecord, DaySummary…
      dates.ts       Tendo-day boundary (day end), DateKey arithmetic
      schedule.ts    Patterns, due logic, schedule versions
      score.ts       Discipline Score, credit, weekly counts
      close.ts       Day close + adaptive weights
      streaks.ts     Commitment / personal streaks, kept rates, 14-day dots
      tone.ts        Mood × tone → curated coach copy
      library.ts     Suggestions, onboarding starters, units
    state/
      store.ts       Persisted app store and all actions
      todayModel.ts  Derived "today" view model shared by screens
      draft.ts       Add/Edit commitment draft shared with Custom schedule
    services/      Boundaries that change implementation by phase (auth, notifications, haptics)
    theme/         Three colour themes, each with ground, panel and band surfaces
    ui/            Kit components, sheets, rows, score bar, theme picker, tab bar
    app/           Routes (Expo Router)
```

The domain layer is deliberately framework-free so the same functions can run in a Supabase Edge Function (day close, weight recalculation) and in the app, which keeps the headline score and the server's record identical.

## Key rules as implemented

- **Tendo day.** `tendoDate(now, offset, timeZone?)` subtracts the user's day end from the wall clock (11 PM = −60 min, 3 AM = +180 min); the server passes the user's IANA timezone, the device passes none. DateKey arithmetic runs on UTC calendar values, so results never depend on the host's timezone (CI runs the tests under five). Days only move forward; a timezone change never reopens a closed day (PRD §32). If the clock later reads *earlier* than the moment of the last advance, that advance was a clock error and `rewindDays` undoes it.
- **Closing.** `closeDays` runs on launch, every minute and on foreground. It closes every unclosed day before today, oldest first, materialising days the app never opened so misses are recorded honestly. Each close freezes a `DaySummary` snapshot (names, points, credit, what was on the board, the threshold) — history never rewrites when a schedule changes. Streaks and the 14-day grid read these snapshots for closed days, so pausing or editing a commitment never rewrites its past.
- **Weights.** After each close: `1 + miss rate` over the last 30 days, rounded to 0.1, capped at ×2.0, only once a commitment has 5 scored occurrences.
- **Score.** `round(Σ points × credit / Σ points × 100)`. Skipped, optional and weekly-target items are out of the denominator. Nothing due → `—`, never 100%. The breakdown shows partial points to one decimal, so the total always reconciles with the headline.
- **Schedules.** Versioned: an edit appends a version effective today; past days resolve the version that applied then.
- **Weekly targets.** Any `perWeek` pattern (the "Times per week" type, or the "3× a week" cadence) is measured on the week and stays on Today until the week's count is met.
- **Hold to complete.** Hold length = `420 + weight × 480` ms. Haptic tick on start, success on completion. Screen readers get a `Complete` accessibility action; the detail screen has `Complete now` (PRD §33).
- **Ordering.** Unfinished first, completed below, preserving the user's order; a just-changed row holds its place for 520 ms, then animates (skipped under Reduce Motion).

## Persistence and failure handling

- **Saved-state versions.** The persisted store carries `STORE_VERSION` (`src/state/migrations.ts`). Changing its shape means bumping the version and adding a step that upgrades the previous version's data, with a test that feeds an old snapshot through it. Settings merge key by key, so a new setting gets its default with no migration.
- **Failed migration.** The original data is copied to `tendo-v1.backup-v<N>`, the error is reported, and the app shows the error screen rather than starting fresh, which would save an empty state over the user's data. The screen offers "Start fresh" (confirmed twice), which waits for the backup write before clearing anything.
- **IDs.** Commitment ids are UUID v4 (`expo-crypto`), the database's key type; store version 2 converted older ids.
- **Error boundary.** The root layout exports `ErrorBoundary` (`src/ui/ErrorScreen.tsx`): a self-contained screen with Try again that doesn't depend on fonts or the UI kit.
- **Crash reporting.** Sentry via `src/services/crash.ts`, on only when `EXPO_PUBLIC_SENTRY_DSN` is set. No PII, no session replay, no console breadcrumbs. Source maps upload during EAS builds when `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` are set in EAS. In Expo Go only JavaScript errors are captured.

## Sync model (Phase 2)

- Every local mutation is appended to an outbox (`{table, id, patch, clientUpdatedAt, deviceId}`) and applied optimistically.
- A sync worker pushes the outbox, then pulls rows changed since the last cursor. Personal rows are last-writer-wins per field, except where a row's `version` diverged on two devices, which surfaces the PRD's "This changed on another device" sheet.
- Day close is authoritative on the server (scheduled Edge Function per timezone bucket) but computed identically on device so the UI never waits.
- Social actions (friend requests, nudges, joins) queue offline with their expiry rules (nudges expire at the recipient's day end; invite codes after 48 h).

## Security and privacy

- RLS on every table. Personal commitments, entries, mood and reflections are owner-only, with no policy granting any other role read access.
- RLS picks rows, never columns. Every table a user can write also has column grants limiting what they may change (members may only `muted`; days only mood, check-in and priority). Anything needing a lock, the server's clock or several writes runs in a `SECURITY DEFINER` function (`respond_friend_request`, `take_recovery_day`, the nudge stamp). See `supabase/migrations/20261218000000_security_hardening.sql`.
- Helpers that read past RLS live in the `private` schema, which the API doesn't serve; policies still call them.
- `supabase/tests/rules.sql` replays each known attack and checks it's refused for the intended reason. The test stub grants privileges through default privileges, as Supabase does, so a migration's REVOKE is tested as it really behaves.
- One device, several accounts: the persisted store holds only the signed-in account. Sign-out parks its data under `tendo-v1:account:<provider:email>` and clears the store; signing in as that account restores it (`src/state/store.ts`). Phase 2 keys this by user id.
- Group visibility is a function of membership plus the member's privacy settings; group scores read only shared-commitment tables.
- Blocking is enforced in RLS (`not exists blocks …`), so a blocked user cannot see, add, invite or nudge.
- Account deletion: `request_account_deletion()` deactivates immediately (hidden, out of groups); `private.purge_due_accounts()`, run daily by a `pg_cron` job (no service-role key needed), purges personal rows after 7 days, scrubs the profile to a "Former member" tombstone that group history keeps pointing at, and deletes the auth user, which removes the email and ends every session. Profiles no longer cascade from `auth.users`.
- Signup creates the profile, privacy settings and notification preferences (`private.on_signup`). References to commitments are keyed on `(id, user_id)`, so they can't point at someone else's.
- The Phase 1 `localAuth` stand-in only runs in development or builds with `EXPO_PUBLIC_LOCAL_AUTH=1` (the `development` and `preview` EAS profiles); a production build fails closed.
