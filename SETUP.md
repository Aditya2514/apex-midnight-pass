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
   The install trigger posts today's race; after that the scheduler posts one race a day. The mod menu's **"APEX: post today's race"** opens today's post (it never duplicates it).
   Keep posting slow on a new account and subreddit: several posts in quick succession can get a new subreddit banned by Reddit's spam filters (it happened to the first test subreddit). Past days stay playable in the game's **This week** tab without any posts.
5. Upload and install the uploaded build:
   ```bash
   npm run deploy
   npx devvit install YourSubreddit your-app-name
   ```
   Lint warnings are fine; only errors stop the deploy.

**Never run `npm run launch`.** It submits the app for public review, which the hackathon rules forbid.

Note: `npm create devvit@latest --template=react` fails on npm 11 ("Unknown cli flag"). If you need the wizard, use `npm create devvit@latest -- --template=react`.
