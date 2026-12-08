# APEX: Midnight Pass

**One night road. One car. Draw the perfect racing line, then watch real physics decide if you were right.**

A daily racing game for Reddit, built with Devvit Web (React, Hono, Redis).

## How to play

1. **Draw your line.** Trace a path with your finger from the green START light to the chequered FINISH.
   - Edge assist: drift past the edge and your line rides along it instead of crashing (it never draws the line for you; nobody has reached Apex with it in testing).
   - An AHEAD window shows the road your finger is hiding. Lift anytime and touch the glowing end to go on.
   - Drag any part of your line to bend it; undo any stroke, bend or clear.
   - Once you lift, the line is coloured by predicted speed (blue fast, red slow). No time is shown, so tries keep their value.
   - Touch any part of your line to redraw it from that point.
   - If your line leaves the road, it turns red before you race.
2. **Hit GO.** Three red lights, then green. A chase camera follows your car, and a live timer shows your gap to the Engineer.
   - Your car takes every corner as fast as its tyres allow. Grip, braking, engine power, drag and downforce are all simulated.
   - Leave the road and you crash.
3. **Beat the Engineer.** Every track has a numerically optimised line, the Engineer's. Medal times come from its time:
   - **Bronze** within 20%
   - **Silver** within 10%
   - **Gold** within 5%
   - **Apex** within 1.5%
   - Beat the Engineer outright if you can.
4. **Five tries a day.** Your best counts. After each run:
   - the result card shows which corner cost you the most time and why
   - a speed trace compares you with the Engineer
5. **After your 5th try:**
   - the Engineer's line and the top-3 ghosts unlock
   - you can race any rival's line side by side from the Scores tab

## The daily loop

- A new race is posted every day at 00:05 UTC with a generated night street circuit and a name like "Cobalt Boulevard".
- **The week has a shape.** The car and the weather change by day, and each car needs a different line (real racecraft):

| Day | Car | Weather | Difficulty |
|---|---|---|---|
| Monday | Kart | Dry | Gentle |
| Tuesday | GT | Dry | Gentle |
| Wednesday | GT | Wet | Steady |
| Thursday | Prototype | Dry | Steady |
| Friday | Kart | Wet | Tricky |
| Saturday | Prototype | Dry | Fiendish |
| Sunday | GT | Dry | Fiendish |

What each car needs:
- **Kart:** little power, lots of grip. Keep your momentum with smooth, wide arcs.
- **GT:** brake straight, turn in wide, clip a late apex.
- **Prototype:** huge downforce. Fast corners are nearly flat out.
- **Wet nights:** 38% less grip.

Also in the daily loop:
- **Streaks:** race the daily to keep your streak alive. Wear it as subreddit flair if you like.
- **This week:** replay the last 7 days as practice.

## Community Grand Prix

- In the **Tracks** tab, anyone can draw a road and choose the car and the weather.
- The server checks it's raceable, then the Engineer drives it to set the medal times.
- Players like their favourites. **Yesterday's most-liked track is posted as today's Community Grand Prix**, credited to its builder.
- Track names are generated, so there's no free text to moderate.
- Each player can publish 3 tracks a day.

## The physics

APEX uses a **quasi-steady-state lap simulation**, the standard method behind real lap-time simulators:

- The car's line is split into 1 m steps.
- A **forward pass** limits acceleration by engine power and the remaining tyre grip.
- A **backward pass** limits braking by the grip left over from cornering.
- Grip is a **friction circle** (braking and cornering share one budget), and its radius grows with **aerodynamic downforce**.
- **Drag** sets the top speed.

Unit tests check it against textbook results: steady cornering speed on a circle, and the power/drag top speed.

The **Engineer** is a multi-resolution optimiser. It searches for the fastest line with the same physics players race against, and finds lines 12–27% faster (in our tests) than driving down the middle of the road.

## Fairness

Runs are decided by the server, not the device:
- The client sends only the line you drew.
- The server re-runs it with the same deterministic physics and records its own time.
- Tries are counted on the server.
  The counter is reserved atomically, and each player has a short per-race lock.
  Parallel requests can't buy a sixth try, a fourth track a day, or a double like.
- Ghost lines stay hidden until you've used your tries.
- Lines are size- and bounds-checked before simulation, so a hostile payload can't exhaust server memory.

## Reddit features used

| Feature | In APEX |
|---|---|
| Interactive posts | Inline feed card (track outline, racers, your best) + full-screen game |
| Scheduler | Daily race at 00:05 UTC + Community Grand Prix post |
| Redis | Tries, best lines, leaderboards, medal counts, streaks, community tracks, likes |
| User flair | Opt-in streak flair |
| Comments | One tap posts your verified result as a spoiler-free comment |
| Login prompt | Logged-out visitors can play; they're asked to log in to save times |

## Accessibility and comfort

- The speed colours avoid the red-green pair that colour-blind players confuse.
- Every control has a label, and touch targets are at least 44 px.
- Reduced-motion mode turns off camera shake and slow-motion.
- Sound has a mute button, and the game remembers your choice.

## Moderator menu

- **APEX: post today's race**
- **APEX: post Community Grand Prix**
- **APEX: post last 3 days (demo)**

## Development

```bash
npm install
npm run login        # once
npm run dev          # playtest on Reddit
npm run test:unit    # physics + track tests (fast)
npm run test:audit   # + security and reliability audit (~2 min)
npm run preview      # standalone playable preview in dist-preview/
npm run deploy       # type-check, lint, upload
```

What the audit covers (36 tests):

| Area | Checks |
|---|---|
| Security | Malformed, NaN and memory-bomb lines; key injection and future days; logged-out writes; unlock and rival bypass; concurrent tries, builds, likes and comments; lock recovery after a Redis error |
| Reliability | A full year of daily tracks (all valid, all finishable, no emergency layout); 3,000 fuzzed lines × 3 cars with no NaN or throws; client and server times identical; leaderboard and medal tally consistent over 400 random runs; day rollover and streaks; bounded cache |
| Performance | Measured separately: verified run 0.65 ms; Engineer ≤ 2.2 s per daily (pre-warmed when posted); longest community build ~5 s. Race renderer adapts its pixel density on slow phones |

Code layout:
- `src/shared/apex.ts`: tracks, physics, the Engineer, medals
- `src/shared/game.ts`: game rules, written against a Redis-like interface (shared by the server and the preview)
- `src/server/`: Devvit routes, posting, flair, comments
- `src/client/`: animated feed card, race renderer (anime-style night street circuit: ink outlines, cel shading, neon city, grandstands with a live crowd, scrolling LED boards, floodlights, TV-helicopter searchlight, finish fireworks, manga speed lines; adapts quality on slow phones), synthesized engine sound, screens
