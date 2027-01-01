# context-window

*You are an agent. Your memory is 40 rooms wide. Remember the key.*

A tiny roguelike about forgetting, played in an amber terminal window.

> **Satire note:** this is a joke game about AI agents and their limited
> context. It is not a technical reference and says nothing accurate about how
> any real system works. Any resemblance to an over-confident assistant is
> entirely intentional.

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
- Riddle doors (`=` and `:`) want a fact you saw earlier: type the answer or
  press 1-4, then Enter.
- Things that look like a key or a note may be mimics. A mimic costs a heart.
  At zero hearts the session ends.
- Find the key and the task fragment, then step on `>` (DEPLOY). Five floors win.
- After a session ends, press **1** for a fresh session: only what is in your
  three memory slots comes along, shown as notes from the last session.
  Press **c** to copy the share line, for example
  `context-window: floor 4, 2 hearts left, 3 rooms forgotten, 1 mimic believed`.

Your best floor is kept in this browser (`localStorage`). Nothing is sent
anywhere.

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

## License

MIT, see `LICENSE`. More from [aion-llm](https://github.com/aion-llm).
