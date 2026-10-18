# STEPS (Roman Urdu): shuru se akhir tak

Is file mein sab kuch hai: install, commands, Antigravity settings, ek prompt, check karna, aur masail ka hal. Commands Windows PowerShell ke liye hain (Mac/Linux par bhi same chalti hain, sirf folder path badal jata hai).

---

## Hissa 1: Computer tayyar karein (sirf pehli baar)

1. **Node.js** install karein: nodejs.org se **LTS** version download karein, install karein (Next, Next, Finish).
2. **Git** install karein: git-scm.com se download karein, default options ke saath install karein.
3. **PowerShell** kholen (Start menu mein "PowerShell" likhein) aur check karein:

```powershell
node -v
git --version
npm install -g pnpm
pnpm -v
```

   `node -v` mein **v20 ya us se ooper** aana chahiye (v22 bhi theek hai).

4. Git ko apna naam batayein (sirf ek baar):

```powershell
git config --global user.name "Aap Ka Naam"
git config --global user.email "aap@example.com"
```
5
5. Agar PowerShell likhe "running scripts is disabled", to ye chalayein aur dobara try karein:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

6. **Antigravity** download karein: antigravity.google se. Install karein, Google account se login karein, aur pehli dafa ka setup wizard poora karein.

7. Laptop ko **sleep se bachayein** (build mein ghanton lag sakte hain): Settings, System, Power, "Screen and sleep" mein sleep ko **Never** kar dein. Charger lagaye rakhein.

---

## Hissa 2: Pack ko kholen

1. `ntu-sports-society-pack.zip` par right-click karein, **Extract All**, aur folder `C:\Projects` chunein (pehle `C:\Projects` bana lein). Ab aap ke paas `C:\Projects\ntu-sports-society` hoga.
2. Us folder mein ye files honi chahiye: `README.md`, `AGENTS.md`, `START_HERE.md`, `PROMPTS.md`, `reference`, `docs`.
3. PowerShell mein ye chalayein (git ka safety net: kuch bigray to wapas ja sakte hain):

```powershell
cd C:\Projects\ntu-sports-society
git init
git checkout -b build
git add .
git commit -m "start: spec and design"
```

---

## Hissa 3: Antigravity mein kholen aur settings karein

1. Antigravity mein **File, Open Folder** se `C:\Projects\ntu-sports-society` kholen.
2. Settings mein (ya setup wizard mein) ye chunein. Naam version ke hisab se thore alag ho sakte hain:

| Setting | Kya chunein |
|---|---|
| Mode (agent panel mein, model ke saath) | **Planning** (Fast nahi) |
| Review Policy | **Always Proceed** (ya "Agent Decides") |
| Terminal execution | **Auto** (agent khud faisla karta hai, khatarnak commands pooch leta hai) |
| Allow List (terminal) | `pnpm`, `npm`, `npx`, `node`, `git`, `ls` add karein |
| JavaScript execution (browser) | **Request review** (jab pooche to Approve karein) |

   Bilkul bagair roke chalana chahein to terminal ko **Turbo** / "Always proceed" kar dein, lekin phir agent aap ke computer par koi bhi command chala sakta hai.

---

## Hissa 4: Ek prompt se sab kuch banwayein

1. Agent panel mein **naya chat** kholen.
2. `START_HERE.md` kholen, "The one prompt" wala poora text copy karein, chat mein paste karein, Enter dabayein.
3. Agent pehle plan likhega, phir khud phases chalayega. Aap sirf dekhte rahein.
4. Jab browser ki ijazat maange to **Approve** karein.
5. Agar agent koi sawal pooche to jawab dein. Agar usage limit ya error se ruk jaye to **naya chat** kholen aur `START_HERE.md` ka "If it stops half way" wala prompt paste karein. Kaam `PROGRESS.md` aur git commits ki wajah se zaya nahi hota.

---

## Hissa 5: Jab agent khatam kare

Agent ke jawab mein 5 cheezein hongi: kaise chalana hai, har page ke screenshot, `PROGRESS.md`, jo cheezein abhi placeholder hain, aur jo faislay aap ko karne hain.

1. Terminal mein folder ke andar ye chalayein:

```powershell
cd C:\Projects\ntu-sports-society
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm schedule:validate
pnpm build
pnpm dev
```

2. Browser mein **http://localhost:3000** kholen.
3. **Phone jaisa dekhne ke liye:** Chrome mein **F12**, phir **Ctrl+Shift+M**, aur width **360** aur **390** karke har page dekhein. Asli phone par dekhne ke liye (phone aur PC ek hi Wi-Fi par): `pnpm dev -H 0.0.0.0` chalayein, `ipconfig` se PC ka IPv4 address dekhein, aur phone ke browser mein `http://<IP>:3000` kholen.
4. **Ye pages check karein:** Home, Schedule (Day 1 se 5, Men/Women), Squads, Results (bracket), Champions, About, phir demo sign-in se Team dashboard aur Admin (Overview, Schedule, Settings).
5. **Design se milayein:** `docs/design/html/index.html` ko double-click karke kholen aur apni site se compare karein.
6. Bigar jaye to design review ka prompt `PROMPTS.md` mein hai ("Design review").

---

## Hissa 6: Apna asli data daalein

1. Placeholders dekhne ke liye: `pnpm check:content`
2. `src/data/` mein squads, committee, champions, announcements, contacts, photos asli kar dein (agent se bhi karwa sakte hain: "src/data/committee.json mein ye asli naam daal do").
3. Classes, sports ya rest rule badlein to:

```powershell
pnpm schedule:generate
pnpm schedule:validate
```

4. **Rest rule badalna:** Admin, Rules and settings mein "Rest between matches, any sport". 60 minute rakhne se kuch tournaments ko Day 6 ki zaroorat parti hai. 30 se 45 minute rakhein to sab Day 5 tak khatam hota hai.
5. Launch se pehle:

```powershell
pnpm check:content -- --strict
```

   Ye tab tak fail hoga jab tak koi placeholder baqi hai.

---

## Hissa 7: Internet par lagana (optional)

1. github.com par naya khali repository banayein (naam `ntu-sports-society`).
2. Terminal mein:

```powershell
git add .
git commit -m "build complete"
git remote add origin https://github.com/AAPKA-USERNAME/ntu-sports-society.git
git push -u origin build
```

3. vercel.com par GitHub se login karein, **Add New, Project**, apna repository chunein, framework **Next.js** rehne dein, **Deploy** dabayein.
4. **Asli sign-in aur live data ke liye (baad mein):** supabase.com par naya project banayein, agent se kahein "Supabase adapter ko connect karo", aur `.env.local` mein ye daalein (Vercel ke Environment Variables mein bhi):

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...      (sirf server par, kisi ko mat dikhayein)
ALLOWED_EMAIL_DOMAINS=...
ADMIN_EMAILS=...
```

   `SUPABASE_SERVICE_ROLE_KEY` ko kabhi GitHub par na dalein.

---

## Masail aur hal

| Masla | Hal |
|---|---|
| `pnpm` not found | `npm install -g pnpm`, phir PowerShell band karke dobara kholen |
| "running scripts is disabled" | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Port 3000 masroof hai | `pnpm dev -p 3001` |
| Agent ruk gaya ya limit aa gayi | Naya chat, "If it stops half way" wala prompt (`START_HERE.md`) |
| Agent ne ghalat cheez bana di | `git log --oneline` se commit dekhein, phir `git reset --hard <commit-id>` |
| Schedule check fail | Agent se kahein: "Fix the cause. Do not loosen a rule to make it pass." |
| Phone par layout bigra | Agent se kahein: "Check at 360 px. No horizontal page scroll; tables become cards below 720 px." |
| Agent ne naya package laga diya | "Remove it and use what is already in the plan." |

---

## Fori commands (cheat sheet)

```powershell
cd C:\Projects\ntu-sports-society
pnpm install            # packages
pnpm dev                # site chalayein: http://localhost:3000
pnpm schedule:generate  # schedule dobara banayein
pnpm schedule:validate  # schedule ke rules check
pnpm schedule:simulate  # 300 tournaments ka test
pnpm check:content      # placeholders ki list
pnpm test               # tests
pnpm build              # production build
git log --oneline       # ab tak ke commits
```
