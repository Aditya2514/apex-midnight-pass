# Getting APEX running on Reddit

This is the path that worked for the live deployment (app `apex-aditya`, subreddit r/ApexMidnightPass).

You need **Node 24 or newer**. Check with `node -v`.

1. Install and log in:
   ```bash
   npm install
   npx devvit login        # approve in the browser
   npx devvit whoami
   ```
2. Register the app. If you forked this repo, first change `"name"` in **both** `devvit.json` and `package.json` to a new unique name (lowercase, hyphens). Then:
   ```bash
   npx devvit init --force
   ```
   Inside an existing project this only registers the name with Reddit. It does not overwrite code.
3. Create a test subreddit yourself at reddit.com/subreddits/create (Public, under 200 members).
   The CLI's automatic playtest subreddit fails on new accounts with "could not find the newly created playtest subreddit".
4. Playtest:
   ```bash
   npx devvit playtest YourSubreddit
   ```
   The install trigger posts today's race. From the subreddit's mod menu you can also run **"APEX: post today's race"** and **"APEX: post last 3 days (demo)"**.
5. Upload and install the uploaded build:
   ```bash
   npm run deploy
   npx devvit install YourSubreddit your-app-name
   ```
   Lint warnings are fine; only errors stop the deploy.

**Never run `npm run launch`.** It submits the app for public review, which the hackathon rules forbid.

Note: `npm create devvit@latest --template=react` fails on npm 11 ("Unknown cli flag"). If you need the wizard, use `npm create devvit@latest -- --template=react`.
