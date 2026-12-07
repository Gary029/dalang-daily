# Devpost video: shot list (under 60 seconds)

The video is optional on Devpost and must be under one minute. Record the
game at phone size with the sound on: the gamelan carries the edit. Captions
in quotes are on-screen text, not voice-over (judges often watch muted). A
voice-over is optional; if you record one, say the captions.

| Time      | Shot                  | On screen                                                                                                  | Caption                                                                 |
| --------- | --------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0:00–0:05 | The opening           | The recap: the screen is dark, the lamp catches, yesterday's shadows rise with the gong, "Tonight" appears | "Every night, the next scene of one story."                             |
| 0:05–0:12 | Warm-up               | Semar's coach line: Closer, Arm; the shadow fills the gold outline; gamelan phrase and gong                | "Pose the puppet until its shadow fits the outline exactly."            |
| 0:12–0:22 | A hard day            | Drag a puppet across and up; Shoulder, Elbow, Head; send a decoy back to the chest                         | "Both arms bend at shoulder and elbow, like real wayang kulit."         |
| 0:22–0:28 | Sunday: the big scene | Three wayang, the palace hall and banners behind them                                                      | "Sunday: three wayang on stage. Two puppets in the chest don't belong." |
| 0:28–0:35 | The turn-around       | Solve; "See the dalang's side": the 3D reveal swings round to the lamp and the puppets                     | "Then the screen turns around."                                         |
| 0:35–0:42 | The result            | The pusaka card turns gold; the story chapter; open Leaders (week, streak, gold)                           | "Earn the pusaka. Read the next chapter. Climb the boards."             |
| 0:42–0:48 | Serat Dalang          | The book: pusaka, wayang met, the story chapters                                                           | "69 pusaka and a whole year of the Mahabharata and Ramayana."           |
| 0:48–0:56 | The last scene        | "The book is full": the panakawan, then the gunungan planted in the middle; Dalang Sejati                  | "Fill the book and the dalang plants the gunungan."                     |
| 0:56–0:59 | End card              | Title on the kelir                                                                                         | "Dalang: Bayang Harian. Daily wayang on Reddit."                        |

## How to get each shot quickly (browser demo)

Start the local game (`npm.cmd run local` in `C:\Users\marve\dalang-daily`),
set the browser to phone size (F12, then Ctrl+Shift+M), and open:

- The opening and the warm-up: `http://localhost:5173/game.html` in a private
  window (a fresh player sees the warm-up; the recap plays from day 2 on).
- The recap on its own: `game.html?warm=done&day=2`.
- A hard day: `game.html?warm=done&day=3` (Thursday) or `day=5` (Saturday).
- Sunday: `game.html?warm=done&day=6`.
- A result card without solving: add `&solved=1` to any of the above.
- The full book and the last scene: `game.html?warm=done&album=all`, open
  the book, press "The book is full: watch the last scene".

Or record the real thing in the Reddit app on your phone (r/dalang_wayang_dev)
for the opening and one solve; it shows the game where it lives.

## Recording and editing on this PC

- Record the browser: Windows key + Alt + R (Xbox Game Bar) starts and stops
  a recording with sound; files go to Videos\Captures.
- Record the phone: the phone's own screen recorder, with media sound on.
- Edit: Clipchamp (comes with Windows 11). Cut to the times above, add the
  captions as text, keep the gamelan as the only sound.
- Export 1080×1920 (vertical) or 1920×1080 with the phone frame centred.
- Upload to YouTube as Unlisted and paste the link into `docs/DEVPOST.md`
  (the "Video" line) and the Devpost form.
