# Devpost submission draft: APEX: Midnight Pass

## Tagline
Draw the perfect racing line through tonight's neon street circuit, then watch real lap-time physics decide if you were right.

## Inspiration
Every racing driver learns one idea first: wide on entry, clip the apex, wide on exit. We wanted a daily game where that idea *is* the game. You don't steer; you plan. Then physics delivers the verdict, the same way engineers simulate laps before a race weekend.

## What it does
- **One race a day.** A generated night street circuit, lined with grandstands and a live crowd. Draw your line from the start lights to the flag, hit GO, and a chase cam follows your car while a live timer shows your gap to the Engineer.
- **Real physics.** A quasi-steady-state lap simulation with a friction circle, engine power, drag and downforce. You can't fake a line: corners have honest speed limits, braking zones are real, and leaving the road means a crash.
- **The Engineer.** Every track has a numerically optimised line. Medal times (Bronze, Silver, Gold, Apex) come from its time, and you can beat it outright.
- **Coaching, not just scores.** After each run you see which corner cost you the most time, why ("the Engineer carried 12 km/h more through T3"), and a speed trace against the Engineer.
- **A week with shape.** The car and the weather change daily (kart, GT, prototype; wet nights), and each needs a different line, straight out of real racing theory.
- **Five tries, then ghosts.** Your best of five counts. Then the Engineer's line and the top-3 ghosts unlock, and you can race any rival side by side.
- **Community Grand Prix.** Players draw tracks; the Engineer sets their medals. Yesterday's most-liked track becomes today's Grand Prix, credited to its builder.
- **Coins and a garage of 18 cars.** Daily races, streaks and new medals pay coins (server-verified, once a day each). Spend them on 18 distinct cars, each its own top-down design (not a recolour), from a Bubble Car and a Tokyo Taxi to an Open-Wheeler and a Jet Car, plus Gold Leaf for Apex drivers. Looks only, so medals stay fair.
- **Reddit-native.** A feed card with the track outline, verified result comments, streak flair, leaderboards and medal counts.

## How we built it
- **Platform:** Devvit Web, with a React client, a Hono server and Redis.
- **Shared engine:** track generation, physics, the Engineer and medals live in one dependency-free TypeScript module used by both client and server. The server re-runs every submitted line to verify the time.
- **Game rules:** written once against a Redis-like interface. The Devvit server uses real Redis; the standalone preview uses an in-memory store. What we play-tested is what ships.
- **Renderer:** a Canvas 2D chase camera with speed-sensitive zoom, look-ahead and trauma-based shake. Plus headlight cut-outs in the darkness, brake glow, sparks, rain, kerb strikes, a live g-meter, and engine, tyre and wind sound synthesized with Web Audio.
- **Tracks:** laid out like a road engineer would, with straights and constant-radius arcs, checked for minimum radius and self-overlap.

## Challenges
- **Making shaky fingers fair.** We tuned line smoothing so hand tremor costs about 1–3%, while line choice still swings times by 20%+.
- **An honest benchmark.** Our first optimiser got stuck: it found lines only 3% faster than the middle of the road. A multi-resolution search (stations every 24 m, then 12 m, then 6 m) found 12–27% in our tests, which made the medals meaningful.
- **Sense of speed in 2D.** Zoom that tapers off with speed, look-ahead, and shake under braking and kerb strikes.

## What we learned
Real racing theory transfers. With no hand-tuned rules, the optimiser rediscovers late apexes for the GT, momentum lines for the kart, and flat-out fast corners for the high-downforce prototype.

## What's next
Weekly championships, more cars, sector records, and a "line of the week" picked by the community.

## Built with
devvit, devvit-web, typescript, react, hono, redis, canvas, web-audio, tailwindcss, vite
