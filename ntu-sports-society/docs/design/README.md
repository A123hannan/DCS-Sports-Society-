# Design reference

The design for the NTU Sports Society site and dashboards, exported so any tool can use it.

## What is here

| Path | Contents |
|---|---|
| `html/index.html` | Start here: lists all 10 pages |
| `html/*.html` | Live, responsive prototype pages (fonts self-hosted in `html/assets/fonts`, styles in `html/assets/design.css`) |
| `png/*.png` | Images: 10 desktop pages at 1280 px, plus `home`, `schedule`, `team`, `admin` at 390 px (`*-mobile.png`) |

## How to view

- Double-click `html/index.html`, or run `npx serve docs/design/html` and open the address it prints.
- **Resize the window to 390 px wide** to see the phone layout. In Antigravity, ask the agent to open the page in its browser at both widths.

## Pages and routes

| File | Route | Notes |
|---|---|---|
| `home` | `/` | Hero with up-next card, 5-day glance table, sports, Day 1 matches, champions, announcements |
| `schedule` | `/schedule` | Day tabs, Men / Women, class and sport filters, agenda, rest rule, Finals Day |
| `squads` | `/squads` | Squad card, roster, next match, browse by class |
| `results` | `/results` | Live banner, knockout bracket (scrolls sideways on phones), latest results |
| `champions` | `/champions` | Hall of Fame for men and women, most titles, records |
| `about` | `/about`, `/contact` | Mission, committee, FAQ, contact form |
| `team` | `/dashboard` | Team dashboard (sign-in) |
| `admin`, `admin-schedule`, `admin-settings` | `/admin`, `/admin/schedule`, `/admin/settings` | Admin dashboard |

Match times, class names and the draw come from `reference/data/schedule.generated.json` (seed 2026). Champions, squads, scores, alerts and announcements are **sample data**.

## Prototype class to React component

| Prototype class | Build as |
|---|---|
| `.b` + `.cr .fb .bk .bd .tw .tt` | `SportBadge` (cricket, football, basketball, badminton, tug of war, table tennis) |
| `.b.gn` | `GenderTag` |
| `.smp` | `SampleTag` |
| `.card`, `.p` | `Card` |
| `.btn.pri`, `.btn.out` | `Button` (primary, outline) |
| `.chip`, `.chip.a`, `.tabs` | `Chip`, `ChipRow` (scrolls sideways) |
| `.tr`, `.th`, `[data-l]` | `ResponsiveTable`: columns on desktop, stacked cards with labels below 720 px |
| `.two`, `.eq`, `.g` | Two-column layout (stacks below 860 px), equal columns, auto-fit grid |
| `.gap` | `RestGap` |
| `.ok`, `.note` | `ScheduleCheck`, `NoteCallout` |
| `.bx`, `.win`, `.lose`, `.ft` | `BracketMatch` (winner, loser, footer) |
| `.med` | `Medal` |
| `.dash`, `.side`, `.main` | `DashShell` (sidebar becomes a scrolling tab bar below 860 px) |
| `.kpi` | `KpiTile` |
| `.stp` | `ScoreStepper` (44 px buttons) |

## Rules

- Tokens, type and spacing are in README section 5 (the Tailwind theme). Use those, not the prototype CSS.
- Responsive rules are in README section 5.2. Verify at 360, 390, 768, 1024, 1280 and 1440 px.
- The prototype is static. Behaviour (filters in the URL, sign-in, live scores, dynamic scheduling) comes from README sections 3, 6 and 7.
