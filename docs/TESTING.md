# Testing

How Dalang is tested, following the usual split of game QA into
**functional** testing (does each feature work as designed) and
**non-functional** testing (performance, compatibility, accessibility,
reliability, security, usability), plus Reddit's own launch advice: test
on mobile and desktop, from several kinds of account, in a stable build.

Automatic checks run in CI on every push (`npm test`, `npm run build`,
`npm run check:bundle`). The browser checks below were run on the local
build (`npm run local`) on 7 December 2026.

## Functional

| Area          | What is checked                                                                                                                                                                                              | How                                                   | Result                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------ |
| Puzzle        | Every one of the 374 puzzles has exactly one answer and a true par                                                                                                                                           | `npm run check:bank`                                  | pass                                 |
| Moves         | Every puzzle solves by replaying honest taps; illegal, malformed and impossible taps are refused; undo and reset replay exactly                                                                              | `src/shared/security.test.ts`                         | pass                                 |
| Selection     | Tap picks the shadow under the finger; empty tap keeps the puppet; overlapping shadows keep the held one, a second plain tap passes underneath                                                               | browser script                                        | pass                                 |
| Drag          | Dragging across walks one place per step, up/down changes the distance; pressing on overlapping shadows never switches puppet; dragging past the edge stops there; each step is one move                     | browser script                                        | pass                                 |
| Daily loop    | Warm-up, "Previously" recap, solve, 3D reveal, result card, tale, pusaka, streak, lamp oil                                                                                                                   | browser play-through, `game.test.ts`, `daily.test.ts` | pass                                 |
| Practice week | Start-here post offers Mon–Sun; practice fills the book, never streaks or boards                                                                                                                             | `features.test.ts`, browser                           | pass                                 |
| Boards        | Global boards empty for a new subreddit or a logged-out viewer; far-over-par still scores the base; a new week starts a new board; wrong shadows never score; one day scores once however many posts show it | `features.test.ts`                                    | pass (the last one was a bug, fixed) |
| Seven Nights  | Counts distinct days of one calendar week only                                                                                                                                                               | `features.test.ts`                                    | pass                                 |
| Story         | All 373 days: no scene names a decoy, no scene gives orders, no "next month" spoilers, tales 20–65 words                                                                                                     | `features.test.ts`                                    | pass                                 |
| Sound         | Music starts after the first tap, follows the weekday, dips on a solve, rests for films, stops on mute and resumes on unmute; recorded gamelan replaces the synthesised loop when it arrives                 | browser script                                        | pass                                 |
| Accounts      | Player, moderator (menu actions), logged-out (throw-away store)                                                                                                                                              | `security.test.ts`, playtest on r/dalang_wayang_dev   | pass                                 |

## Non-functional

| Area           | Target                                                                                                       | How                                                        | Result                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Touch targets  | WCAG 2.2 AA 24×24 px minimum, 44×44 px where possible                                                        | measured every button in the browser                       | pass after fixes: top icons 40→44 px, day buttons 27→40 px                                                                             |
| Contrast       | 4.5:1 for text (3:1 for large text)                                                                          | computed for every visible text node on the game screen    | pass                                                                                                                                   |
| Small screens  | No sideways scroll at 320, 375 and 412 px wide                                                               | browser at each width                                      | pass; day picker now one row                                                                                                           |
| Reduced motion | Recap starts on its last frame; lamp flicker, smoke and dust are off                                         | CSS `prefers-reduced-motion` rules                         | in place                                                                                                                               |
| Sound control  | Any music can be stopped (WCAG 1.4.2)                                                                        | mute button stops music and the recap's opening            | pass                                                                                                                                   |
| Reliability    | Sound files unreachable: synthesised gamelan plays instead, no errors; corrupt saves fall back safely        | browser with failing fetches; `security.test.ts`           | pass                                                                                                                                   |
| Performance    | Recordings 2.6 MB in all, fetched only after a tap; lamp effects are compositor-only (opacity and transform) | build output, CSS review                                   | pass                                                                                                                                   |
| Security       | OWASP Top 10 mapping, server replay of taps, no answers in the post                                          | `docs/SECURITY.md`, `check:bundle`, `npm audit --omit=dev` | pass; one upstream moderate advisory (glob via @devvit/web) not in the server bundle                                                   |
| Usability      | Each screen says what to do next; no repeated instructions; plain labels                                     | browser review                                             | fixed: repeated "Tap a shadow" line, shouting caps labels, a result card of tiles and six buttons, a book tab that read "Lakon 373/15" |

## Still to check by hand

- A real phone on the Reddit app (iOS and Android): sound after a tap,
  drag feel, the lamp effects' battery cost.
- Reddit in light mode: the game keeps its own dark night screen.
