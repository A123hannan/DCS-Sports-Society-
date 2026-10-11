# AGENTS.md: standing rules for every agent in this workspace

Read `README.md` first; it is the build specification. Then read `docs/design/README.md` and `reference/scheduler/*.ts`. If this file and the README disagree, ask before acting.

## Project

NTU Sports Society website and dashboards. Next.js App Router, React 19, TypeScript strict, Tailwind v4, pnpm, Node 20+. 31 classes, 62 teams (men's and women's teams are separate), 6 sports, 5 days. Phases 1 to 5 use typed JSON and no database; phase 6 adds Supabase.

## Working method

1. Plan first. Write an implementation plan for the requested phase, list files to create and every dependency, then wait for approval.
2. Work on **one phase at a time** (README section 12). Never start the next phase unprompted.
3. Small, reviewable changes. Edit existing files instead of creating near-duplicates.
4. Finish every phase with the gate, then a walkthrough with screenshots at 360, 768 and 1280 px.

## Gate

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build
```

## Code rules

- TypeScript `strict`; no `any` without a comment. Validate all JSON with Zod in `src/lib/data.ts`.
- `src/lib/scheduler/` is pure: no React, no Next.js, no file access outside `scripts/`. Time is whole minutes from midnight; time zone `Asia/Karachi`. **Start from `reference/scheduler/`; keep its behaviour.**
- A **team** is one class and one gender. Never mix men's and women's teams in a bracket.
- Server components by default; `"use client"` only for interactive widgets. Filters (gender, day, sport, team) live in the URL query.
- `components/ui/` never fetches data.
- Use the design tokens from README section 5 via Tailwind classes. No new colours, no gradients, no emoji icons, no colour-only meaning (badges always show the sport name).
- **Responsive from 360 px.** Below 720 px tables become stacked cards; below 860 px two-column layouts stack and the dashboard sidebar becomes a scrolling tab bar. No horizontal page scroll; only the bracket scrolls inside its container. Tap targets 44 px.
- **Match the design** in `docs/design/`: open `html/index.html` in the browser and compare with `png/` at 390 px and 1280 px. Rebuild it as React components with the Tailwind tokens; do not copy the prototype markup or `design.css`.
- Real `<button>`, `<a>`, `<label>`, `<select>`; visible focus ring; one `<h1>` per page.

## Data and schedule rules

- **Never invent real data.** Use `[Placeholder]` and `"_sample": true`; show the "Sample data" tag.
- **Never hand-edit** generated schedule files. Change inputs, then run `pnpm schedule:generate`.
- Round 1 is concrete and fixed. Later rounds are provisional until both teams are known, then resolved by the engine (README section 3.2).
- Any schedule violation fails the build. Fix the cause; never loosen a rule to pass.
- Do not change without explicit approval: match lengths (cricket 40, football 30, basketball 25, badminton 20, tug of war 10, table tennis 10 minutes), the day window 10:00 to 16:20, the rest settings, or golden tests G1 to G8.

## Security

- Never commit secrets. Keys go in `.env.local`; `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- Every write to `matches` goes through a server action that runs `validateSchedule()` first and writes to `audit_log`.
- Enforce roles with row-level security, not only in the UI.

## Do not

- Add dependencies outside the approved plan.
- Use `localStorage` for anything the site depends on.
- Rewrite files you were not asked to touch.
