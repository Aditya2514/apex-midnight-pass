<p align="center">
  <img src="docs/media/banner.png" alt="APEX: Midnight Pass. Draw the racing line. Real physics decides." width="100%">
</p>

<p align="center">
  <a href="https://www.reddit.com/r/apex_aditya_dev5/"><img alt="Play on Reddit" src="https://img.shields.io/badge/PLAY%20ON%20REDDIT-r%2Fapex__aditya__dev5-FF4500?style=for-the-badge&logo=reddit&logoColor=white"></a>
  <a href="https://developers.reddit.com/apps/apex-aditya"><img alt="App listing" src="https://img.shields.io/badge/Devvit%20app-apex--aditya-1f2340?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="Devvit Web" src="https://img.shields.io/badge/Devvit-Web-FF4500?logo=reddit&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="Hono" src="https://img.shields.io/badge/Hono-server-E36002?logo=hono&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-state-DC382D?logo=redis&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-70%20passing-2ea44f">
  <img alt="Hackathon" src="https://img.shields.io/badge/Reddit-Game%20of%20the%20Day%20Hackathon%202026-ffb74d">
</p>

<h3 align="center">You don't steer. You plan.<br>Draw one line through tonight's neon street circuit, hit GO,<br>and a real lap simulator tells you whether you're a racing driver or a passenger.</h3>

<br>

<table>
<tr>
<td width="44%" align="center">
  <img src="docs/media/race.gif" alt="A full race: countdown, chase camera, live gap to the pace car, photo finish, gold medal" width="300">
  <br><sub><b>One real run</b> (played at 1.4×): GT on <i>Saffron Hairpins</i>. A live gap to the pace car, a step-up to Silver pace,<br>then a photo-finish GOLD at 12.566 against the Engineer's 12.056.</sub>
</td>
<td width="56%" valign="top">

### The 10-second pitch

Every racing driver learns one idea first: **wide on entry, clip the apex, wide on exit**.
APEX turns that idea into the whole game.

- 🌃 **A new night circuit every day**, posted to Reddit at 00:05 UTC.
- ✍️ **Draw your line** with one finger, from the start lights to the flag.
- 🏎️ **Physics delivers the verdict.** Grip, braking, power, drag and downforce are simulated. You can't fake a fast line.
- 🧠 **Beat the Engineer**, a numerical optimiser that drives every track to set the medal times.
- 🖐️ **Five tries a day.** Your best counts. Then the ghosts unlock and you can duel any rival's line.
- 🪙 **Earn coins, build a garage.** Daily races and medals pay coins; spend them on **18 different cars**, from a bubble car to a jet car. Looks only: the physics never changes.

<p align="center"><img src="docs/media/feed-card.png" alt="The inline feed post on Reddit" width="330"><br><sub>How it looks in the Reddit feed: a live track preview, today's car and weather, and one big button.</sub></p>

</td>
</tr>
</table>

---

## 🏁 How a night plays

<p align="center"><img src="docs/media/loop.png" alt="Draw, read, race, finish, learn" width="100%"></p>

| Step | What you do | What the game does |
|---|---|---|
| **1 · Draw** | Trace a line from the green START to the chequered FINISH | Shows the road under your finger in the **AHEAD** window and keeps your line on the tarmac with **edge assist** |
| **2 · Read** | Lift your finger | Colours your line by predicted speed (**blue fast, red slow**) without showing a time, so every try still means something |
| **3 · Race** | Hit **GO**: three red lights, then green | Runs a chase camera with a live gap to the **pace car** for the next medal, corner splits, and a g-meter that shows how close you are to the grip limit |
| **4 · Finish** | Hold your breath | Close finishes go to **slow motion**. Fireworks only fire for a medal you actually earned |
| **5 · Learn** | Read the result | Names the corner that cost you most, how much, and why, with a speed trace against the Engineer |

**Medals** come from the Engineer's time on that exact track:

| Medal | Within the Engineer's time | On today's track (Engineer 12.056 s) |
|---|---|---|
| 🔷 **Apex** | +1.5 % | 12.24 s |
| 🥇 **Gold** | +5 % | 12.66 s |
| 🥈 **Silver** | +10 % | 13.26 s |
| 🥉 **Bronze** | +20 % | 14.47 s |
| 🏆 Beat the Engineer outright | faster than the optimiser | good luck |

---

## ⚡ Adrenaline by design

A replay you only watch is boring. Every system below exists to make the 15 seconds after GO feel like a **chase**, and the next try feel urgent.

| System | What you feel | How it works |
|---|---|---|
| **Pace car ghost** | Someone to beat in *every* race | A ghost drives the centre line at the pace of your **next** medal tier, scaled from the Engineer's speed profile |
| **Live gap** | Every corner is a scoreboard | The timer reads `−0.74 vs Silver pace`, updated every frame |
| **Corner-exit splits** | Feedback every few seconds | A big green or red split flashes at each corner exit: a rising chirp when you're ahead, a low tone when behind |
| **"ON SILVER PACE!"** | The target moves while you're winning | Beat the target mid-race and it steps up one tier: once, with a margin, never all the way to Apex |
| **Last-sector callout** | The final push | `LAST SECTOR · hold it for SILVER!` reads the live gap in race time |
| **"IT'S CLOSE"** | Your pulse in your ears | Inside the medal margin, a heartbeat thumps and the screen edge glows red |
| **Photo finish** | The moment | Within 0.2 s of a medal boundary the last 28 m play at 0.45× speed |
| **Honest verdict** | Wanting one more go | `BRONZE! 0.32 short of SILVER`. Fireworks only for real wins |
| **FINAL TRY** | Try 5 matters | A pulsing button that says *make it count* |
| **DAY DONE** | A reason to stay | Your rank, the Engineer's line unlocked, and a **Race a rival →** button |
| **Rival duels** | Personal revenge | Race your best line against anyone's, side by side: `u/late_apex_larry WINS by 1.032s` |

---

## ✍️ Drawing that respects thumbs

Drawing on a phone is the hardest part of the game, so it borrows the best ideas from drawing and racing games:

| Tool | Inspired by | Detail |
|---|---|---|
| **Edge assist** | Lane assist in racing games | Drift past the edge and your line rides along it instead of crashing. The inside margin grows with corner curvature. In testing, realistic shaky strokes finished **99 %** of the time with assist and **9 %** without. It never draws the line for you |
| **AHEAD window** | Map loupes | Your finger hides the road, so a loupe shows the stretch just ahead of it. It moves out of the way of your hand: finger top-left → window bottom-left; top-right → top-left; bottom-left → top-right; bottom-right → top-left. It models the finger pad (which covers ~50 px above the touch) and a right hand leaning down-right, only switches once your finger is clearly in a new quarter (no flicker), and glides there. Lift anytime and touch the glowing end to carry on |
| **Bend to edit** | Vector pen tools | Drag any part of your line and the nearby points follow with a smooth falloff |
| **Live speed colours** | Telemetry overlays | The line is coloured by predicted speed after you lift. No time is shown, so you still have to race it |
| **Undo, haptics, pen sound** | Sketching apps | 30 steps of undo, a light buzz when your line starts riding the edge or leaves the road, and a soft pen scratch that follows your speed |
| **Tremor smoothing** | Stroke stabilisers | A tuned moving average: hand shake costs about 1–3 %, while line choice swings times by 20 %+ |

---

## 🪙 Coins and the garage

Coins reward the habits that make the game good: coming back daily and chasing a better medal. They never buy speed.

| Earn (paid by the server, for runs it verified itself) | Coins |
|---|---|
| Welcome bonus, once ever | **+50** |
| First race of the day | **+10** |
| Streak bonus | **+2 per streak day**, up to +20 |
| First Bronze / Silver / Gold / Apex **today** | **+5 / +10 / +20 / +40** (reaching a tier also pays any lower tier not yet paid) |

**Worked example:** a new player's first finish pays 50 + 10 + 2 = **62**, enough for the Midnight Coupe straight away. Taking Bronze, then Silver later that day, adds 5, then 10. On day 7 of a streak, the first race alone pays 10 + 14 = 24.

**18 cars to collect**, each drawn as its own top-down body (not a recolour), cheapest first:

| Price | Cars |
|---|---|
| free | Factory (the day's own Kart, GT or Le Mans Prototype) |
| 60–100 | Midnight Coupe · Bubble Car · Sakura Kei · Night Courier van · Dune Buggy |
| 120–180 | Rally Hatch · Pickup Truck · Chrome Roadster · Drift Coupe · Muscle '69 |
| 200–300 | Tokyo Taxi · Stock Car · Interceptor · Endurance Proto · Open-Wheeler |
| 350–450 | Neon Wedge · **Gold Leaf** (only after an **Apex** medal) · Jet Car |

A body is drawn over the day's physics car, so a Jet Car on Kart day is exactly as fast as a Bubble Car: same footprint, same wheels, same lap time. The leaderboard only ever measures your line.

Why it can't be gamed:
- Only **today's daily race** pays. Community tracks and past days don't, so you can't farm coins on an easy track you built yourself.
- Each payout is a **once-a-day flag claimed atomically**. Five tries, or five parallel requests, can't pay the same medal twice.
- Buying **claims ownership, then spends coins atomically**, and rolls both back if you're short. Coins never go negative, and an item is never paid for twice.
- The coin count in the header **waits until your race finishes** before it updates, so it can't spoil the result.

---

## 📅 The week has a shape

Monday is gentle. The weekend is fiendish. Every car needs a different line, straight out of real racing theory.

| Day | Car | Weather | Difficulty |
|---|---|---|---|
| Monday | Kart | Dry | Gentle |
| Tuesday | GT | Dry | Gentle |
| Wednesday | GT | 🌧 Wet | Steady |
| Thursday | Le Mans Prototype | Dry | Steady |
| Friday | Kart | 🌧 Wet | Tricky |
| Saturday | Le Mans Prototype | Dry | Fiendish |
| Sunday | GT | Dry | Fiendish |

| Car | Mass | Power | Tyre μ | Downforce area | What it wants |
|---|---|---|---|---|---|
| **Kart** | 165 kg | 16 kW | 1.45 | none | Keep your momentum: smooth, wide arcs |
| **GT** | 1300 kg | 360 kW | 1.55 | 1.7 m² | Brake straight, turn in wide, clip a late apex |
| **Le Mans Prototype** | 950 kg | 480 kW | 1.70 | 4.2 m² | Fast corners are nearly flat out; brake impossibly late |

Wet nights cut tyre grip to **62 %**.

<p align="center"><img src="docs/media/meta.png" alt="Telemetry, scores, community tracks and the week view" width="100%"></p>

---

## 🔬 The physics: a real lap simulator

APEX uses a **quasi-steady-state (QSS) point-mass lap simulation**, the same method engineers use in real lap-time simulators. Your line is split into 1 m steps, then:

```mermaid
flowchart LR
  A["Your line<br/>(1 m steps)"] --> B["Curvature κ<br/>at every step"]
  B --> C["Corner speed limit<br/>grip vs downforce"]
  C --> D["Forward pass<br/>engine + leftover grip"]
  C --> E["Backward pass<br/>braking + leftover grip"]
  D --> F["Speed = min of both"]
  E --> F
  F --> G["Lap time<br/>Σ ds / v"]
```

**1 · Corner speed.** Sideways grip must hold the car on the arc, and downforce adds grip as speed rises:

$$m\,\kappa\,v^2 = \mu\left(m g + k_{down}\,v^2\right) \quad\Rightarrow\quad v_{max} = \sqrt{\frac{\mu\, m\, g}{m\kappa - \mu\, k_{down}}}, \qquad k_{down} = \tfrac12 \rho\, C_L A$$

**2 · The friction circle.** Braking and cornering share **one** grip budget. Whatever isn't used sideways is left for speeding up or slowing down:

$$F_{long} \le \sqrt{F_{grip}^2 - F_{lat}^2}, \qquad F_{grip} = \mu\left(m g + k_{down} v^2\right)$$

**3 · Top speed.** Engine power against aerodynamic drag:

$$v_{top} = \sqrt[3]{P / k_{drag}}, \qquad k_{drag} = \tfrac12 \rho\, C_D A$$

### Worked example: why each car wants a different line

The formulas above, with each car's real data from `src/shared/apex.ts`:

| Corner radius | Kart dry / wet | GT dry / wet | Le Mans Prototype dry / wet |
|---|---|---|---|
| Tight, 25 m | 68 / 53 km/h | 71 / 56 km/h | 78 / 60 km/h |
| Medium, 40 m | 86 / 68 km/h | 91 / 71 km/h | 103 / 78 km/h |
| Fast, 80 m | 120 / 96 km/h | 132 / 102 km/h | **165** / 118 km/h |
| *Top speed* | *120 km/h* | *341 km/h* | *332 km/h* |

How to read it:
- **Kart:** a fast corner is already at its 120 km/h top speed. It has no power to recover lost speed, so momentum lines win.
- **GT:** huge power, modest grip. Corners cost the most time, so a late apex and an early throttle win.
- **Le Mans Prototype:** downforce makes it **25 % faster** than the GT through an 80 m corner. Lines that would be suicidal in the GT are flat out here.
- **Rain** takes about 20–30 % off every corner speed: same track, new line.

The unit tests check the simulator against textbook results: steady-state cornering on a circle and the power–drag top speed.

---

## 🧠 The Engineer

Every track has a benchmark line found by a **multi-resolution optimiser**. It uses the same physics you race with, and you can beat it outright.

```mermaid
flowchart LR
  S["Centre line"] --> A["Coarse search<br/>stations every 24 m"]
  A --> B["Refine<br/>every 12 m"]
  B --> C["Polish<br/>every 6 m"]
  C --> E["Engineer's line<br/>→ medal times"]
```

- Our first optimiser got stuck only **3 %** faster than the centre line. The coarse-to-fine search finds lines **12–27 %** faster in our tests, which is what makes the medals mean something.
- With no hand-tuned racing rules, it **rediscovers real racecraft**: late apexes for the GT, momentum arcs for the kart, flat-out fast corners for the prototype.
- It runs in **≤ 2.2 s** per daily track and is pre-warmed when the post is created, so players never wait.

---

## 🛡️ Fair play: the server is the referee

Your phone never says what your time was. The server works it out.

```mermaid
sequenceDiagram
  autonumber
  participant P as Your phone
  participant S as Devvit server (Hono)
  participant R as Redis
  P->>S: POST /api/run { line }
  S->>S: size and bounds checks (≤ 2,900 points, ≤ 6 km)
  S->>R: atomically reserve a try + per-player lock
  alt sixth try / duplicate request
    S-->>P: refused, nothing recorded
  else allowed
    S->>S: re-run the same deterministic physics
    S->>R: record the server's time, update the boards
    S-->>P: verified result + coaching
  end
```

| Attack | Defence |
|---|---|
| Send a fake time | The client sends only the **line**. The server re-runs the physics and records its own time |
| Spam parallel requests for a 6th try | Tries are **atomically reserved** (`incrBy`, rolled back on failure) under a short **per-player lock** |
| Memory-bomb the server with a huge line | Lines are **bounded** before decoding: max 2,900 points and 6 km |
| Peek at rivals' lines early | Ghosts are **locked** until you've used your 5 tries |
| Double-like a track, or a 4th build a day | Parity-based likes and atomic daily counters |
| Inject keys or race a future day | Keys are validated, future days are refused |

---

## 🧡 Reddit-native

| Reddit feature | In APEX |
|---|---|
| **Interactive posts** | Animated feed card (live track preview, racers, your best) and a full-screen game |
| **Scheduler** | A new daily race at 00:05 UTC; the Community Grand Prix as a separate job at 00:35 UTC (never two posts at once) |
| **Redis** | Tries, best lines, leaderboards, medal counts, streaks, community tracks, likes |
| **Comments** | One tap posts your **verified** result as a spoiler-free comment, written from your own race (medal, tries, improvement, rank) and worded differently for every player, so a busy thread never looks like a wall of bot comments |
| **User flair** | Opt-in streak flair: *🔥 7-day streak* next to your name |
| **Moderator menu** | Post (or open) today's race · post the Grand Prix |
| **Logged-out visitors** | Can play. They're asked to log in only to save a time |
| **Reddit's webview** | No outside network requests and no `eval` in the bundle; `devvit.json` validated against Devvit's own schema; the app posts at most twice a day, 30 minutes apart, and never duplicates a post |

**Community Grand Prix:** anyone can draw a road in the **Tracks** tab and pick the car and weather. The server checks it's raceable, the Engineer sets the medals, and **yesterday's most-liked track becomes today's Grand Prix**, credited to its builder. Track names are generated, so there's no free text to moderate.

---

## 🏗 Architecture

```mermaid
flowchart TB
  subgraph Client["Client · React 19 + Canvas 2D"]
    UI["Screens<br/>Race · Scores · Tracks · This week"]
    RND["Race renderer<br/>chase cam · neon city · crowd · fireworks"]
    AUD["Web Audio<br/>engine · tyres · pen · heartbeat"]
  end
  subgraph Shared["src/shared · zero dependencies"]
    ENG["apex.ts<br/>tracks · physics · Engineer · medals"]
    GAME["game.ts<br/>game rules over a Redis-like interface"]
  end
  subgraph Server["Devvit server · Hono"]
    API["/api routes"]
    JOBS["Scheduler · triggers · mod menu"]
  end
  RED[("Redis")]
  PREV["Standalone preview<br/>in-memory store"]
  UI --> API
  RND --> ENG
  API --> GAME --> ENG
  JOBS --> GAME
  GAME --> RED
  PREV --> GAME
```

The idea that holds it together: **the physics and the game rules are written once.** The browser previews your line with the same `apex.ts` the server uses to verify it, so client and server times are identical (and tested to be). The game rules in `game.ts` are written against a tiny Redis-like interface. The Devvit server plugs in real Redis, and the standalone preview plugs in an in-memory store. **What we play-tested is what ships.**

<details>
<summary><b>Renderer details</b> (click to open)</summary>

- **Touge-anime look:** ink outlines and cel shading baked into the car sprites, manga speed lines.
- **A full night street circuit:** grandstands with a live crowd wave and camera flashes, pit garages, scrolling LED boards, floodlights, and a TV-helicopter searchlight sweeping the track.
- **Fake-3D city:** buildings rise with perspective (the roof scales by `1 / (1 − h·k)`), with lit windows and neon trims.
- **Feel:** speed-sensitive zoom, look-ahead, trauma-based shake, headlight cut-outs in the darkness, brake glow, sparks, kerb strikes, rain.
- **HUD:** live gap, a g-meter with a GRIP-LIMIT ring, and a mini-map of the whole track.
- **Adaptive quality:** the pixel ratio steps 2 → 1.5 → 1.2 → 1, then a *lite* tier, and the choice is remembered per device.
- **Sprites painted once** (stands, pits, LED text). No `shadowBlur` in the hot path.
</details>

---

## ✅ Quality bar

| Area | Evidence |
|---|---|
| **Audit suite** | **60 tests**, all passing (`npm run test:audit`), including a **30-day economy simulation** (3 seeds) where an independent model must agree with the server to the coin, every day, and the AHEAD window rule checked at **21,826 fingertip positions** on 4 phone sizes |
| **Server routes** | **10 tests** (`npm run test:server`) driving the real Hono routes through a fake Devvit runtime, including a **1,500-request fuzz attack** (hostile bodies, 7 identities, 20 requests at a time): no server errors, no prototype pollution, tries ≤ 5, coins ≥ 0, no stuck locks |
| **Security** | Coin farming, double payouts, overspending and double-buys under parallel requests; malformed, NaN and memory-bomb lines; key injection and future days; logged-out writes; unlock and rival bypasses; concurrent tries, builds, likes and comments; lock recovery after a Redis error |
| **Reliability** | A full **year** of daily tracks (all valid, all finishable); **3,000 fuzzed lines × 3 cars** with no NaN or throw; client and server times identical; boards consistent over 400 random runs; day rollover and streaks |
| **Speed** | A verified run takes **0.65 ms** on the server. The Engineer takes ≤ 2.2 s per daily |
| **Frame rate** | With the CPU slowed 4× to mimic a budget phone: drawing **59–60 fps**, racing **37–50 fps**, adapting as it goes |
| **Browser playtests** | Scripted Playwright days (five tries, medals, coaching, unlock card, rival duel, 0 px layout shift), real touch input (one stroke and lift-and-continue), 12 races in one session (memory flat, 58–60 fps), and fault injection: storage blocked or corrupted, no audio, server errors, a dropped connection, slow networks, 280 px to 1920 px screens, 125 % text |
| **Slow networks and impatient taps** | A loading screen on first load (with a slow-connection note), a loading layer for anything that takes longer than 0.2 s, and one request per action: 5 instant taps on GO send **one** run and spend **one** try; 5 taps on a slow race open send **one** request. A failed first load retries itself, then offers **Try again**; a run the server could not save says so |
| **Older phones** | No JavaScript newer than iPhone Safari supports; fallbacks for `roundRect` (iOS 15) and `webkitAudioContext` (before iOS 14.5) |
| **Accessibility** | Speed colours avoid the red–green pair; every control is labelled; touch targets ≥ 44 px; reduced motion turns off shake and slow motion; mute is remembered |

---

## 🚀 Run it yourself

```bash
git clone https://github.com/Aditya2514/apex-midnight-pass
cd apex-midnight-pass
npm install

npm run preview        # standalone playable build in dist-preview/ (no Reddit needed)
npm run test:unit      # physics + track tests (fast)
npm run test:audit     # + security, reliability, economy, comment and AHEAD-window audits (~5 min)
npm run test:server    # the real server routes on a fake Devvit runtime, incl. a 1,500-request fuzz
```

To run it on Reddit (Node 24+, a Reddit account), follow **[SETUP.md](SETUP.md)**: `devvit login` → `devvit init --force` → playtest on your own subreddit → `npm run deploy`.

> ⚠️ Never run `npm run launch` for the hackathon build. It submits the app for public review.

<details>
<summary><b>Repository map</b></summary>

```text
src/
├─ shared/
│  ├─ apex.ts              tracks, QSS physics, the Engineer, medals, edge assist
│  ├─ game.ts              game rules (tries, boards, streaks, community, likes, coins)
│  ├─ garage.ts            the 18 garage cars and coin payouts
│  ├─ api.ts               typed request/response contracts
│  ├─ *.test.ts            physics, security, reliability and coin audits
├─ server/                 Hono routes, scheduler, triggers, menu, flair, comments
├─ client/
│  ├─ race/
│  │  ├─ renderer.ts       chase cam, plan view, drawing input, tension systems
│  │  ├─ world.ts          street circuit scenery, stands, city, lights
│  │  ├─ car.ts            cel-shaded car sprites
│  │  ├─ bodies/           18 garage car bodies on a shared drawing kit
│  │  └─ audio.ts          synthesized engine, tyres, pen, heartbeat
│  ├─ screens/             Race, Scores, Tracks, This week, Telemetry, Builder
│  └─ components/          animated feed card, garage and UI bits
└─ preview/                in-memory server for the standalone preview
docs/media/                README images
```
</details>

---

## 🗺 What's next

- **Weekly championships:** points across the week's seven nights and a Sunday podium post.
- **Sector records:** the fastest T1–T6 on each track, with a ghost for each sector.
- **Line of the week:** the community votes on the most beautiful line, not only the fastest.
- **More cars:** a rally car on low-grip surfaces and a heavy truck that hates braking.

---

<p align="center">
  Built solo by <b>Aditya</b> for Reddit's <b>Game of the Day Hackathon 2026</b> on Devvit Web.<br>
  Started from Reddit's Devvit React template (BSD-3-Clause, see <a href="LICENSE">LICENSE</a>).<br><br>
  <i>Wide on entry. Clip the apex. Wide on exit. See you on tonight's grid.</i> 🏁
</p>
