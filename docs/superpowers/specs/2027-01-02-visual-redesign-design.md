# Tendo visual redesign

Status: approved and built, with three colour themes to choose from. First mockup: `2027-01-02-visual-redesign-mockup.png`.

## Why

The app looks generic: every element is the same rounded box, the score is a stock gauge, the logo reads
as a loading spinner, and one accent colour does every job. Belal wants it better and far from looking
AI-made, using a split-complementary scheme with the 60-30-10 rule.

## Goals

- A look built on what only Tendo does: closing the day's books, with avoided commitments worth more.
- Split-complementary colour in 60-30-10 proportions.
- A choice of three colour themes in Settings.
- All existing behaviour kept: copy, scoring, navigation, hold-to-complete, accessibility actions.

Non-goal: new features beyond the theme choice. The look would fail if it came back to
stacked rounded cards, or if pink spread until it stopped meaning anything.

## Colour

| Theme | 60% ground | 30% panel | 10% accent |
| --- | --- | --- | --- |
| Teal (default) | `#0C2F33` | Sand `#EEDCC3` | Pink `#E8669A` |
| Indigo | `#20204F` | Pale lime `#DCEBC9` | Orange `#F28F2E` |
| Daylight | `#D9E6EB` | Burgundy `#4A1420` | Yellow `#F2CB2E` |

Each is split-complementary; `tokens.test.ts` checks the hues and the text contrast. Every theme defines the
same colours for three surfaces (ground, panel, band), so a component picks up whatever it sits on.
Teal and Indigo can also use a pure black ground. The rest of this section describes Teal.

Base hue 186. Its complement is 6, so the split complements are 36 and 336, 30 degrees either side.

| Share | Colour | Hex | Use |
| --- | --- | --- | --- |
| 60% | Deep teal | `#0C2F33` | Background |
| 30% | Sand | `#EEDCC3` | The ledger panel, kept points, main text on teal |
| 10% | Pink | `#E8669A` | What needs you: priority, main button, days below the line |

Supporting tints: teal line `#2C5256`, soft text on teal `#A9C0C0`, rule on sand `#CDB899`, soft text on
sand `#48595A`. All text pairs are at least 4.5:1. The split describes the app overall; a single screen can vary.

- Kept is solid. Not yet is outlined. State never depends on colour alone.
- Pink means "act here", so deleting doesn't use it. Destructive buttons are outlined and say what they do.
- Saved settings migrate: Warm dark becomes Teal, and Pure black becomes Teal with the pure black option on.
  `20270102000000_themes.sql` does the same for accounts.

## Type and shape

- Archivo for text, Archivo Narrow Bold for numbers. Both are open fonts that replace Montserrat.
- Sentence-case headings. No tracked capital labels.
- Square corners, ruled lines and full-width bands. Boxes only for inputs.
- Tabs are words with a pink underline, without icons.

## Screens

- **Today:** large score beside the coach line, then a bar split by commitment. Width is the commitment's
  points; it fills by credit, so partial progress shows. Priority is a pink band, the rest sit on the sand ledger.
- **Progress:** one column per closed day with the success line. Days below it are pink. Stats are ledger rows.
  Days without a score leave a gap.
- **Check-in and other choices:** large words on ruled lines; the chosen one becomes a sand band.
- **Everything else** uses the same parts through the shared components.
- **Logo, app icon, splash:** a mark made from the split bar.

## Approaches

1. Recolour the current layout. Quick, but the boxes and gauge that make it generic stay.
2. **Redraw the shared parts and the key screens (proposed).** Changes what people see and leaves the logic alone.
3. Rebuild on a component library. More work, and it brings back a stock look.

## Order

Colours, type and shared parts; Today; Progress and score; remaining screens; logo, icon and splash.
Today is shown for feedback before the rest. PRD section 36 is superseded on colour and type.

## Checks

Typecheck, unit tests, all bundles, before and after screenshots of each screen, contrast checks, large
text sizes, and long lists (15 commitments) in the bar and the ledger.
