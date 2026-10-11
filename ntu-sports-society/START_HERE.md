# START HERE: build everything in one go

## Three steps

1. **Unzip** this pack and open the `ntu-sports-society` folder in Antigravity. Install Node.js 20+ and pnpm first.
2. **Set it up to run on its own** (Settings, or the first-run setup wizard; exact names vary by version):
   - **Mode:** choose **Planning** next to the model picker in the agent panel (not Fast).
   - **Review Policy:** **Always Proceed** (never stops to ask for plan or artifact review). If your version has **Agent Decides**, that also works but may pause now and then.
   - **Terminal execution:** **Auto** (the agent decides; risky commands still ask), and add an **Allow List** for `pnpm`, `npm`, `npx`, `node`, `git`, `ls` so routine commands never stop it. Choose **Turbo** or "Always proceed" only if you accept it running any command on your computer.
   - **JavaScript execution (browser):** leave on **Request review** and approve when it asks, or set **Always Proceed** only on a throwaway machine.
   - **Safety:** run `git init` and `git checkout -b build` in the folder first, so you can undo everything.
3. **Paste the prompt below** and let it run. When it finishes, review the result against `docs/design/`.

## The one prompt

```
You are building the complete NTU Sports Society website and dashboards in this workspace, end to end, in one run.

READ FIRST, in this order: README.md, AGENTS.md, docs/design/README.md, reference/scheduler/*.ts. Open docs/design/html/index.html in the browser and study every page at 1280 px and 390 px wide.

HOW TO WORK
1. Write one implementation plan for everything (list every dependency). Then proceed without waiting for my approval, unless you hit a stop condition below.
2. Execute README section 12 in order: Phase 0, 1, 2, 3, 4, 5, then Phase 6 (see below), then Phase 7. Skip Phase 8 (launch).
3. Follow AGENTS.md at all times.
4. Initialise git and commit after each phase ("phase N: <summary>").
5. Keep PROGRESS.md in the repo root: a checklist of phases with status and notes. Update it after every phase so work can be resumed.
6. After each phase run the gate: pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build. If it fails, fix it before moving on. Never loosen a rule, skip a check, or delete a test to make it pass.
7. After each UI phase, compare your pages with docs/design/html and docs/design/png at 390 px and 1280 px and fix every visible difference.

PHASE 6 WITHOUT ACCOUNTS
I have not created a Supabase project. Build the data layer behind a repository interface with two adapters: a dev adapter (in-memory, seeded from src/data) and a Supabase adapter, plus SQL migrations and row-level security policies. Use the dev adapter whenever the Supabase environment variables are missing. Add a demo sign-in that lets me choose a role (visitor, team rep, scorer, admin). Dynamic scheduling must work in dev mode: entering a result must place the next match according to README section 3.2, validated, with a log entry.

DATA
Use reference/data/schedule.generated.json for classes, teams, sports, venues and the plan. Everything else (squads, champions, committee, announcements, contacts) is a clearly marked placeholder or sample record. Never invent real data.

STOP AND ASK ONLY IF
- a required decision is missing from README section 14 and cannot be a setting (the rest rule is already a setting: default 60 minutes),
- a check keeps failing after three honest attempts, or
- you need a secret or an account.

WHEN FINISHED
Give me: (1) how to run it, (2) a screenshot of each page at 390 px and 1280 px, (3) the PROGRESS.md checklist, (4) what is still placeholder, (5) the decisions I still need to make.
```

## If it stops half way

Long runs can stop (usage limits, a timeout, a crash). Nothing is lost: the agent keeps `PROGRESS.md` and commits after each phase. Paste this to continue:

```
Continue the NTU Sports Society build. Read PROGRESS.md, README.md and AGENTS.md. Find the first phase that is not finished, run the gate to see the current state, fix anything failing, then continue through the remaining phases exactly as in the original instructions, updating PROGRESS.md and committing after each phase.
```

## What you still decide afterwards

- The rest rule (README section 3.3): the default is 60 minutes between matches of the same team; changing it is one setting in Admin, Rules and settings.
- Real squads, committee, champions, photos and contacts (README section 13).
- Create the Supabase project when you want real sign-in and live data; until then the demo sign-in works.

## Prefer to go slowly?

Use `PROMPTS.md` to run one phase at a time with a review in between.
