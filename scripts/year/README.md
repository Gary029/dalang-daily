# The story calendar

One lakon per month, one scene a day, from December 2026 to November 2027
(then the year repeats). Each month is `scripts/year/<YYYY-MM>.ts`, default
exporting a `MonthSpec` (see `types.ts`). Days before 1 Dec 2026 use the
original Bima Suci week; `2026-12.ts` also holds a prologue scene for
`2026-11-30`.

| Month   | Lakon                                                  |
| ------- | ------------------------------------------------------ |
| 2026-12 | Bale Sigala-gala (the house of lac)                    |
| 2027-01 | Gatotkaca Lahir (Gatotkaca's birth)                    |
| 2027-02 | Babad Wanamarta (clearing the forest, founding Amarta) |
| 2027-03 | Pandawa Dadu (the dice game)                           |
| 2027-04 | Arjuna Wiwaha                                          |
| 2027-05 | Kresna Duta                                            |
| 2027-06 | Bima Suci (Dewaruci)                                   |
| 2027-07 | Sinta's abduction (the golden deer)                    |
| 2027-08 | Hanoman Duta                                           |
| 2027-09 | Rama's bridge and the fall of Kumbakarna               |
| 2027-10 | Baratayuda I: Abimanyu and Gatotkaca fall              |
| 2027-11 | Baratayuda II: Karna and Duryudana fall                |

## Rules for every scene

- **Faithful.** The main beats follow the real lakon as told in Javanese
  wayang (check sources online and list them). Where a dalang adds standard
  set pieces (jejer court scene, perang gagal, goro-goro with the punakawan,
  perang kembang with Cakil, perang brubuh), stage them the way a dalang
  would and keep them tied to this month's story. Don't present invented
  detail as tradition; leave out what you can't verify.
- **Connected.** Each tale ends on a hook that the next day's scene picks
  up. The month's last scene closes the lakon and points to next month.
  Prefer keeping a character on stage across consecutive days (the
  generator starts them where yesterday's scene ended).
- **Cast size by weekday** (UTC date): Mon 1, Tue 1, Wed 2, Thu 2, Fri 2,
  Sat 3, Sun 3. **Decoys:** Mon 1, Tue 1–2, Wed 2, Thu 2, Fri 2–3, Sat 2,
  Sun 2. Decoys should be plausible (similar build) but must be different
  ids from the cast. Only ids from `FIGURE_IDS`.
- **Pusaka** on every Sunday and on the month's last day. Reuse an existing
  id from `src/shared/pusaka.ts` when it fits this story (each existing one
  at most once in the year); otherwise add it to `newPusaka` with a verified
  3–5 sentence story and source. Give each pusaka once in the whole year.
- **Settings:** palace, mountain, forest, sea, camp, village, garden, city,
  heaven.
- **Writing:** titles ≤ 32 characters; `scene` 1–2 sentences, `tale` 25–60
  words. Plain, vivid English with Javanese names spelled consistently. No
  moral one-liners at the end, no "not just X", no lists of three for
  rhythm, no rhetorical questions except a real hook.
