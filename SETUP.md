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

## Setting up a test subreddit without getting it banned

The first test subreddit (r/ApexMidnightPass) was banned under Reddit's Rule 2, most likely by automated spam detection: a brand-new account and subreddit, then several app posts within seconds. Reddit doesn't publish its spam rules, so nothing here is a guarantee, but this avoids the pattern that caused it:

1. **Ask the Devvit team first** if a previous test subreddit was banned. Making a replacement on your own can count as ban evasion.
2. Prefer a subreddit created by an **older, active account**, with your app account's owner added as a moderator.
3. Make it look like a real community **before** installing: description, a rule or two, an icon and banner, and one normal text post written by a person.
4. Install once. The install posts exactly one race. Don't click the mod menu repeatedly (it no longer duplicates, but there's no need).
5. Don't ask friends to upvote, join en masse, or comment the same thing: that's vote and content manipulation (also Rule 2).
6. Keep it under 200 members for the hackathon, and Public.

The app itself posts at most two things a day, 30 minutes apart: the daily race (00:05 UTC) and, only if someone built and liked a track, the Grand Prix (00:35 UTC).

