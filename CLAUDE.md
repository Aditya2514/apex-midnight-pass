# APEX: Midnight Pass — notes for Claude Code

Reddit Game of the Day Hackathon entry (Devvit Web). Deadline: Wed 9 Dec 2026, 07:30 IST.

## Hard rules
- NEVER run `npm run launch` or `devvit publish`. It submits the app for public review, which the hackathon rules forbid.
- Do not change game code to "fix" lint warnings; only errors block deploy.
- Ask the user before anything that touches their Reddit account beyond upload/install/playtest.

## Deploy steps (follow SETUP.md)
1. `node -v` must be 24+.
2. The app name must match in `devvit.json` and `package.json`. It is `apex-aditya` (deployed; the live test subreddit is r/apex_aditya_dev5, created by Devvit's playtest flow; the first one, r/ApexMidnightPass, was banned).
3. `npm install`
4. `npx devvit login` (opens a browser; the user approves), then `npx devvit whoami`.
5. `npm run dev` → playtest on an auto-created test subreddit; report the subreddit link to the user. The user tests on their phone. Do not bulk-post: the first test subreddit (r/ApexMidnightPass) was banned under Rule 2, most likely by spam automation after several quick posts from a new account.
6. `npm run deploy` (tsc + lint + `devvit upload`).
7. `npx devvit install r/<test-subreddit> <app-name>` so the subreddit runs the uploaded build.
8. The user makes the subreddit Public (under 200 members) in Reddit's mod tools; Claude cannot do this from the terminal.

## Checks
- `npm run test:types`, `npm run lint`, `npm run build` (the production build `deploy` uses), `npm run test:audit` (60 tests must pass), `npm run test:server` (10 tests: routes + 1,500-request fuzz).
- `devvit build` is not a real command: it only prints "Did you mean init?". Use `npm run build`.
- If a step fails, show the full error and fix the cause; don't retry blindly.
