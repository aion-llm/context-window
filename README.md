# context-window

*You are an agent. Your memory is 40 rooms wide. Remember the key.*

A tiny roguelike about forgetting, played in an amber terminal window.

**[Play it in your browser](https://aion-llm.github.io/context-window/)**. A satire game: no install, no tracking.

> **Satire note:** this is a joke game about AI agents and their limited
> context. It is not a technical reference and says nothing accurate about how
> any real system works. Any resemblance to an over-confident assistant is
> entirely intentional.

![The start screen](media/start.png)
![The first room of the dungeon for seed 5](media/play.png)

## How to play

Press **1** on the start screen for a new run, or **2** for the daily run (the
same dungeon for everyone, picked from the UTC date). Open a link with
`?seed=N` to replay a specific dungeon.

- Move with the arrow keys or WASD. Every room you enter costs tokens.
- You only remember the last few rooms. Older ones turn into `?`, and the notes
  and opened doors from them fade.
- Press **m** to write a note into one of three memory slots. Slots are never
  forgotten. Press **c** once per floor to compact your last 6 rooms into a
  lossy summary.
- Press **r** to have the room and its exits read out in the log (handy with a screen reader, where the map is drawn as text art). It says only what the map shows.
- Press **v** to switch sound on or off. Sounds are a few synthesized beeps, no audio files; the choice is kept in this browser.
- Riddle doors (`=` and `:`) want a fact you saw earlier: type the answer or
  press 1-4, then Enter.
- Things that look like a key or a note may be mimics. A mimic costs a heart.
  At zero hearts the session ends.
- Find the key and the task fragment, then step on `>` (DEPLOY), which also gives
  back one heart. Five floors win. Letters on the map are room types (B break
  room, S server closet, M meeting room, A archive, L lobby, C supply cupboard).
- After a session ends, press **1** for a fresh session: only what is in your
  three memory slots comes along, shown as notes from the last session.
  Press **c** to copy the share line, for example
  `context-window: floor 4, 2 hearts left, 3 rooms forgotten, 1 mimic believed`.
  A daily run adds its date: `context-window daily 2027-01-01: floor 4, ...`.

Your best floor, and a one-line record of sessions, wins and the deepest floor, are kept in this browser (`localStorage`) and shown on the start screen. Nothing is sent
anywhere.

## Balance

`node tools/bot.js` plays 200 seeded runs with a simple policy (explore to the
nearest unvisited room, take the key and the task fragment, copy facts into
memory when a riddle door is closed, then walk to DEPLOY; it cannot tell a
mimic from a real item) and prints the win rate and average floor reached. With
mimics per floor at 1, 1, 1, 2, 3 and one heart back on every DEPLOY it wins
34.5% of 200 runs (31.5% over 1000), reaching floor 5 on average, which is the
target of roughly 25 to 40 percent for a careful player. Wrong riddle answers
cost tokens only, so riddles are about time, not patience. `node test.js`
fails if the bot's win rate leaves that band.

## Accessibility

Everything works from the keyboard (Tab never gets trapped, focus is visible),
only the event log is a polite live region, and animation is switched off under
`prefers-reduced-motion`. On touch devices (coarse pointer) an on-screen d-pad
and memory/compact/number/Enter/Esc buttons appear; they press the same keys.
Contrast of the amber palette (WCAG ratios, checked by `node test.js`, which
requires at least 4.5:1): amber `#ffb000` on the window 10.56, on the panel
10.02, on the title bar 7.57; dim amber `#bd8200` on the window 5.86, on the
panel 5.56; window colour on amber buttons 10.56.

## Run it

Open `index.html` in a browser. No build step, no dependencies, no network.

To run the logic tests: `node test.js`

To regenerate the screenshots in `media/` (headless Chrome, no other tools): `sh tools/screenshot.sh`. Set `CHROME=/path/to/chrome` if it is not found.

## License

MIT, see `LICENSE`. More from [aion-llm](https://github.com/aion-llm).
