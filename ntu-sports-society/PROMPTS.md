# PROMPTS.md

Copy one prompt at a time into Antigravity (Planning mode). Approve the plan, let the agent build, check the result, then move on.

## Before you start

1. Unzip, open the `ntu-sports-society` folder in Antigravity.
2. Have Node.js 20+ and pnpm installed.
3. Use Planning mode and keep the review policy on "Request Review".

## Phase prompts

**Phase 0: Foundation**
> Read README.md, AGENTS.md and docs/design/README.md completely, then read reference/scheduler/*.ts. Open docs/design/html/index.html in the browser and look at every page at 1280 px and 390 px wide. Do not write code yet. Produce an implementation plan for Phase 0 only, list every dependency you intend to add, then wait for my approval.

**After approval**
> Approved. Execute Phase 0. When finished run the gate from AGENTS.md and give me a walkthrough with screenshots at 360, 768 and 1280 px.

**Phase 1: Data**
> Plan then execute Phase 1 of README section 12. Use reference/data/schedule.generated.json for classes, teams, sports and venues. Everything else is a clearly marked placeholder.

**Phase 2: Scheduler**
> Plan then execute Phase 2. Port reference/scheduler to src/lib/scheduler with types and tests G1 to G8. Keep its behaviour; show me the output of the simulate script next to the table in README section 3.3.

**Phase 3: UI kit**
> Plan then execute Phase 3. Build every component in README section 8 and a /styleguide route. Compare each against docs/design/png at 390 px and 1280 px.

**Phase 4: Society pages**
> Plan then execute Phase 4: Home, About, Committee, Contact, Champions. Match docs/design/html/home.html, about.html and champions.html.

**Phase 5: Tournament pages**
> Plan then execute Phase 5: Schedule, Squads, Results with bracket, sports pages and calendar export. Filters live in the URL. Match schedule.html, squads.html and results.html.

**Phase 6: Auth and dashboards**
> Plan Phase 6 first and wait for my approval. It adds Supabase, roles and row-level security, the team dashboard and the admin dashboard, and dynamic scheduling when results arrive.

**Phase 7: Polish**
> Plan then execute Phase 7: metadata, sitemap, empty and error states, gallery, accessibility and performance.

**Phase 8: Launch**
> Run pnpm check:content --strict and list every remaining placeholder. Then prepare the Vercel deployment steps.

## Design review (use after any UI phase)

> Open docs/design/html/<page>.html and the running app side by side at 390 px and 1280 px. List every visible difference in layout, spacing, colour, type and behaviour. Fix them, then show before and after screenshots.

## If something goes wrong

- The agent adds a dependency you did not approve: "Remove it and use what is already in the plan."
- A schedule check fails: "Fix the cause. Do not loosen a rule to make it pass."
- The layout breaks on a phone: "Check at 360 px. No horizontal page scroll; tables become cards below 720 px."
- The agent starts the next phase: "Stop. Finish the current phase and run the gate first."
There are many loopholes in the schedule of the games as it is not balnaced, the no of games are not same like day 1 has no game of cricket. Destroy the scheduler and build a new one it should have feature like current the start and end day of event , the start and end timing of each day and sport the gap between the game of atleast 1 hour of each clas like they played cricket and then after one hour they can play another game but not in that one hour of rest and then also thee balanced no of games for each day of whole event time span and finals only on the last day no other match on the last day and match are sorted acccording to time and use 1-12 and thwn 1-12 time span using am and Pm. after one loss the team is removed from the tournament of that particular game like they play the cricket lost it so they are removed from cricket tournament.
first reead the current scheduler just add things in t and one more things the admin should be able to swap or edit the schdeule like if two matches of cricket is happening so if he swap the opponent of every team or change it with the class in class pool so that oppenent which is being change with other should be swaped. Read the tournament current schedule and make such changes in it 
