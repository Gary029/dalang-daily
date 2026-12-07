# Security

Dalang runs as a Devvit Web app: the post (React, in Reddit's webview) talks
only to its own server (Hono, on Reddit's Devvit runtime), which keeps state
in the app's own Redis. There are no accounts, passwords, payments or
third-party services of our own: Reddit authenticates the player and the
server asks Devvit who they are. This document maps the app to the OWASP
Top 10 (2021) and lists what is enforced, how it is tested, and what is left.

## What an attacker could want

1. **Win without playing:** a gold pusaka, a streak, the top of a post's
   leaderboard, or a better rank in their flair.
2. **Learn the answer** before solving.
3. **Use the game to reach other players:** links or markdown in a
   player-made scene name that later appears in a post title, or in a
   comment posted under someone else's name.
4. **Waste resources:** spam comments or posts, or make the server run the
   solver over and over.
5. **Break the server** with malformed input.

## OWASP Top 10 (2021)

| Risk                                               | How it applies here                             | What we do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A01 Broken access control**                      | Who is playing; which post; mod-only actions    | The player is `reddit.getCurrentUsername()` and the post is `context.postId`, both from Devvit, never from the request. Every save is keyed by them. Logged-out players get a throw-away in-memory store, so nothing they send is kept. Menu actions are `forUserType: moderator` in `devvit.json`. The scheduler, trigger and menu routes live under `/internal/*`, which Devvit calls, not the post.                                                                                                                                                                                                                                                       |
| **A02 Cryptographic failures**                     | No secrets or personal data of our own          | The only secret is the CI upload token, kept as a GitHub Actions secret (`DEVVIT_AUTH_TOKEN`) and never printed. Profiles hold game progress only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **A03 Injection**                                  | Text a player writes reaches Reddit; Redis keys | Scene names are reduced to letters, numbers, spaces and simple punctuation (`cleanTitle`), and names that look like links or mentions are refused (`checkShadow`), so they can't carry markdown, links or `u/` mentions into post titles or comments. Comment text is rebuilt with the same filter (`shareText`). React escapes everything it renders; there is no `dangerouslySetInnerHTML`. Redis keys are built from Devvit's ids, Reddit usernames and server-made ids, never from free text.                                                                                                                                                            |
| **A04 Insecure design**                            | The game trusts the client                      | It doesn't. The post sends the list of taps it made and the server **replays them from the opening scene** (`src/shared/moves.ts`): illegal taps, joints the day doesn't allow, and undo beyond what the post keeps are refused. The move count, the gold card, the share trail and the leaderboard all come from the replay. The answer never ships to the post (`npm run check:bundle` fails the build if it does), and the server re-checks every solve against the stored target.                                                                                                                                                                        |
| **A05 Security misconfiguration**                  | Devvit permissions                              | `devvit.json` asks only for Redis, the Reddit API, and acting as the user for `SUBMIT_COMMENT` and `SUBMIT_POST`, the two things the game does in a player's name, each only when the player taps the button. Reddit hosts the page, its CSP and headers.                                                                                                                                                                                                                                                                                                                                                                                                    |
| **A06 Vulnerable components**                      | npm dependencies                                | `npm audit --omit=dev` reports one moderate advisory (GHSA-c6wh-w8c3-cv3g, in `glob`, reached only through `@devvit/web`'s own dependencies, no fix released yet): it concerns `ignore` patterns when listing files, and `glob` is not in the server bundle (checked: nothing of it appears in `dist/server/index.cjs`), so the game never runs it. The advisories in the dev tree (`tmp`, `isomorphic-git`, `inquirer`) come from the `devvit` upload CLI, which is a dev dependency and is not in the server bundle (checked: none of it appears in `dist/server/index.cjs`). Dependabot opens weekly update PRs; GitHub Actions are pinned by commit SHA. |
| **A07 Identification and authentication failures** | Login                                           | Reddit's. The app has no login of its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **A08 Software and data integrity failures**       | Build and deploy                                | CI runs typecheck, lint, unit tests, the puzzle-bank gate (one answer for each of the 374 puzzles) and the bundle check before anything deploys. Saved profiles are parsed defensively: a corrupt save falls back to an empty profile instead of crashing.                                                                                                                                                                                                                                                                                                                                                                                                   |
| **A09 Logging and monitoring failures**            | Errors on the server                            | Failures are logged with `console.error` to the Devvit logs (`devvit logs`), without player data beyond the Reddit username Devvit already has.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **A10 Server-side request forgery**                | Outbound requests                               | None. The server makes no HTTP requests of its own; it calls only Devvit's Redis and Reddit APIs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Limits and abuse

- **Request bodies** are read with `readBody`: over 64 KB, not JSON or not
  an object, and the request is refused with a 400, not a crash.
- **Taps per solve:** at most 2000; each tap at most 24 characters.
- **Player-made shadows:** one per player per day, checked _before_ the
  solver runs, so repeated requests cost a Redis read, not a solve. Up to 4
  puppets and 3 on stage keep the solver under about a second.
- **Result comments:** one per player per post; a second tap copies the text
  instead of posting again.
- **Hints:** at most three per player per post (`revealHint`).
- **Global boards** (`/api/leaders`) are read-only and keyed by Reddit
  username; they are written only by a calendar solve the server has
  replayed. Practice days and player-made shadows never reach them.
- **Profile size:** saved scenes are capped at 70 (`MAX_SCENES`).

## Tests

`src/shared/security.test.ts` covers the edge cases:

- every one of the 374 puzzles solves by replaying honest taps, and the
  replay counts every tap (a smaller claim can't reach the board);
- malformed taps (wrong types, padded or negative indices, unknown tools,
  extra fields, over-long strings, too many taps) and impossible ones (a head
  on a Monday, a tool on a puppet in the chest, walking off the trunk, undo
  with nothing to undo or past the post's undo depth) are refused;
- scene names lose markdown, HTML and emoji, full-width letters are folded,
  names are cut to 60 characters, and names with links or mentions are
  refused; a comment never carries markdown from a title;
- poses are checked field by field (out of range, fractional, NaN, wrong
  types, missing fields);
- corrupt saves and post records fall back safely;
- every day from far in the past to far in the future (leap days included)
  has a puzzle; solving twice changes nothing.

## Known limits

- **Bots can still play well.** The replay proves the taps are legal and
  counts them; it can't tell a person from a script that computes good
  taps. The answers aren't in the post, so a bot would have to solve the
  shadow itself. Leaderboards are per post and for fun; there are no prizes.
- **Scene names are filtered, not moderated.** A rude name made of plain
  words can still be posted. The post goes out under the player's own
  account (or the app's, if Reddit refuses that), so the subreddit's
  moderators, AutoModerator and Reddit's own filters apply to it.
- **The Pages demo** (`build:local`) runs the server logic in the browser
  for testing; it contains the answers and keeps nothing. It is not the app
  on Reddit.
- **Devvit platform limits** (rate limits on the Reddit API, Redis quotas)
  are Reddit's; we rely on them for anything beyond the limits above.
