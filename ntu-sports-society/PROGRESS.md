# NTU Sports Society — Project Progress Checklist

Status tracking across all build phases for the NTU Sports Society portal and dashboards.

- [x] **Phase 0: Foundation**
  - Scaffold Next.js App Router (React 19, TS strict, Tailwind v4, pnpm)
  - Configure ESLint, Prettier, Vitest, Playwright, TypeScript config
  - Setup tokens in `src/styles/globals.css` (Tailwind v4 `@theme`, Sora & DM Sans fonts)
  - Layout primitives: `SiteHeader` (scrolling nav), `SiteFooter`, root layout
  - Gate check: passed `pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build`
  - Responsive verification at 360px, 768px, 1280px

- [x] **Phase 1: Data Architecture & Contracts**
  - Data contracts: `src/lib/types.ts`
  - Zod schemas: `src/lib/schemas.ts`
  - JSON data store in `src/data/`: `classes.json`, `teams.json`, `sports.json`, `venues.json`, `settings.json`, `committee.json`, `announcements.json`, `gallery.json`, `champions.json`, `squads/`
  - `src/lib/data.ts` loaders with runtime Zod validation
  - Script: `scripts/check-content.ts` (`pnpm check:content`)
  - Gate check

- [ ] **Phase 2: Scheduler Engine & Tests**
  - Port reference scheduler to `src/lib/scheduler/`: `constraints.ts`, `bracket.ts`, `feasibility.ts`, `plan.ts`, `resolve.ts`, `validate.ts`, `simulate.ts`, `index.ts`
  - Scripts: `scripts/generate-schedule.ts`, `scripts/validate-schedule.ts`, `scripts/simulate.ts`
  - Vitest test suite covering Golden Tests G1 to G8:
    - G1: Rest boundary check
    - G2: Team clash across sports (H1)
    - G3: Seed 2026 plan (360 matches, 62 teams, 0 violations)
    - G4: Cricket grounds & day allocation constraints
    - G5: Match durations match spec
    - G6: 300 simulation replay (0 violations, 0 unplaced)
    - G7: 30 min crossRest simulation passes 100% by Day 5
    - G8: Property tests across arbitrary team sizes
  - Gate check

- [ ] **Phase 3: UI Kit & Primitives**
  - Primitives: `SportBadge`, `GenderTag`, `SampleTag`, `NoteCallout`, `StatusPill`, `Chip`, `ChipRow`, `Button`, `Card`
  - Layout & Data: `ResponsiveTable` (converts to stacked cards with `data-label` below 720px), `DashShell` (sidebar converts to tab bar below 860px)
  - Styleguide route: `/styleguide` displaying all components, variants, and responsive states
  - Axe accessibility compliance
  - Gate check

- [ ] **Phase 4: Society Pages**
  - Home page (`/`): Hero, Up-Next card, 5-day tournament at a glance table, 6 sport cards, Day 1 matches table, defending champions, announcements, gallery, about strip, footer
  - About page (`/about`): Mission, four pillars, committee cards, FAQs, contact form
  - Champions page (`/champions`): Defending champions (Men/Women), past winners tables, Most titles leaderboard, records and awards
  - Contact page (`/contact` or `/about#contact`)
  - Comparison with `docs/design/html` and `docs/design/png` at 390px and 1280px
  - Gate check

- [ ] **Phase 5: Tournament Pages**
  - Schedule page (`/schedule`): Day tabs (Days 1–5), Men/Women toggle, Class picker, Sport chips, Agenda table with Confirmed/Provisional badges, Rest rule aside with ScheduleCheck ("0 rule violations in 360 matches"), Finals Day table
  - Squads page (`/squads`, `/squads/[team]`): Sport chips, Men/Women toggle, Class chips, Squad card (Captain, Vice-captain, Manager, Roster table), Aside (next match, team's other sports, browse by class)
  - Results & Bracket page (`/results`): Live banner, 4-round bracket (Round of 16, QF, SF, Final) with sideways scroll on mobile, latest results table
  - Sports detail page (`/sports/[sport]`): Sport rules, venues, format, fixtures
  - Calendar export (`/api/ics/[team]`): `.ics` generation
  - URL query synchronization (`?g=male|female&day=1&sport=...&team=...`)
  - Visual comparison at 390px and 1280px
  - Gate check

- [ ] **Phase 6: Auth, Dashboards & Dynamic Scheduling (with Dev Adapter)**
  - Repository interface `TournamentRepository` with DevAdapter (in-memory, seeded from `src/data/`, stateful during session/dev) and SupabaseAdapter
  - SQL migrations (`supabase/migrations/`) & Row Level Security (RLS) policies
  - Demo sign-in modal/role switcher: Visitor, Team Rep, Scorer, Admin
  - Team Dashboard (`/dashboard`): Team switcher, Next match card, My day timeline with amber rest chips, My tournament path table, alerts, squad progress bar
  - Admin Overview (`/admin`): KPI tiles, Live control (steppers with 44px buttons, Finish match button), Dynamic scheduling log, Rest between matches policy card, Quick actions, Validate schedule & Resolve next round triggers
  - Admin Schedule Manager (`/admin/schedule`): Validation banner, day tabs, Both/Men/Women filters, table with Edit and Move actions with validation re-check
  - Admin Rules and Settings (`/admin/settings`): Sports table, tournament rules, Tournaments enabled matrix
  - Dynamic scheduling in Dev mode: score entry resolves next round matches per section 3.2, checks rules, and records placements to log
  - Visual comparison at 390px and 1280px
  - Gate check

- [ ] **Phase 7: Polish & Production Readiness**
  - Metadata, Open Graph tags, sitemap.xml, robots.txt
  - Empty, loading (skeletons), and error states (retry)
  - Offline-friendly caching & accessibility pass (WCAG AA, tap targets >= 44px, no horizontal scroll)
  - Performance & Gate check: `pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build`
