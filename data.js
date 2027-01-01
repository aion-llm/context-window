// Game content (riddles, log lines, room types) lives here.
var CW_DATA = {
  PICKUP: {
    key: ['Got the key. I will obviously remember this.', 'A key. I am certain I know which door it opens.'],
    note: ['Noted: %l. I will obviously remember this.', 'Wrote down %l. My memory is excellent, for reference.'],
    coin: ['A coin. I will not lose track of this, statistically.', 'Coin acquired. Budget concerns resolved.'],
    fragment: ['Got a piece of the task (%l). It fits the rest, I assume.', 'Picked up %l. I remember the rest of the task fine.']
  },
  MIMIC: [
    'It was not a %k. It was a mimic wearing a %k costume. -1 heart.',
    'The %k bit me. I am told this is called hallucinating. -1 heart.',
    'A confident %k, a confident mistake. It was a mimic. -1 heart.',
    'I was sure that %k was real. It had teeth. -1 heart.'
  ],
  PORTAL_NEEDS_TASK: 'The DEPLOY portal hums. It wants the key and the task fragment. I have the key. The task is a rumour.',
  PORTAL_DOWN: 'DEPLOY. Down to floor %n. My window is now %w rooms wide. I feel great about that.',
  WIN: 'DEPLOY succeeded on the last floor. The task is done. I will remember none of it.',
  DEAD: 'Out of patience. The session ends here.',
  LOCKED: ['The exit is locked. I had a key for this. Somewhere.', 'Locked. I planned for that. The plan is in a room I no longer remember.'],
  TITLE_ART: 'CONTEXT-WINDOW\nYou are an agent. Your memory is 40 rooms wide. Remember the key.',
  START_TEXT: 'Press 1 for a new run.\nPress 2 for the daily run (same dungeon for everyone, by UTC date).',
  START_LOG: 'Ready. Press 1 for a new run or 2 for the daily run.',
  DAILY_LOG: 'Daily run for %d (UTC).',
  COPIED: 'Copied the share line. Proof that I remember something.',
  COPY_SELECTED: 'The clipboard said no. The share line is selected: press Ctrl+C or Cmd+C.',
  LEGEND_START: '1 new run \u00b7 2 daily run',
  LEGEND_ENDED: '1 new run (a fresh session: only your memory slots come along) \u00b7 2 daily run \u00b7 c copy the share line',
  ENDED_SCREEN: '=== SESSION ENDED ===\nThe context was cleared. Nobody is sure by whom.\nThe agent will now confidently start over, as if nothing happened.\n(Nothing happened. That is the whole problem.)',
  WIN_SCREEN: '=== TASK DONE ===\nDEPLOY succeeded. The session is over and the agent already forgot why.',
  NOTES_HEAD: 'Notes from the last session (the only thing that survived):',
  NOTES_NONE: 'No notes from the last session. The slots were empty. I remember that part clearly.',
  NOTES_LOG: 'Fresh session. A stranger left me notes in my memory file. The handwriting is mine. I do not recall writing them.',
  ENDED_LOG: 'Session ended. Press 1 for a fresh session, 2 for the daily, c to copy the share line.',
  LEGEND_OVER: 'Enter continue',
  PRESS_ENTER: 'Press Enter to continue.',
  LEGEND_PLAY: 'arrows / WASD move \u00b7 m memory file (1-3, Esc closes) \u00b7 c compact the last 6 rooms (once per floor) \u00b7 at a riddle door type the answer or 1-4, Enter, Esc backs off \u00b7 = : riddle door \u00b7 ? forgotten room \u00b7 @ you \u00b7 > DEPLOY portal (needs the key, and the task fragment to go down; floor 5 wins) \u00b7 k key \u00b7 n note (capital K N = the real one, known because its room is remembered) \u00b7 x mimic that bit you \u00b7 $ coin \u00b7 f task fragment \u00b7 ! fact',
  KIND_NAME: { key: 'key', note: 'note', coin: 'coin', fragment: 'task fragment' }
,
  POOLS: {
    colour: ['red', 'blue', 'green', 'grey', 'violet', 'orange', 'teal', 'beige'],
    name: ['Priya', 'Gustav', 'Marigold', 'Bjorn', 'Tallulah', 'Osric', 'Dolores', 'Fennimore']
  },
  // kind: code (3 digits), colour or name. label is the short note you carry, fact is the line shown in its room.
  RIDDLES: [
    { kind: 'code', q: 'The door asks: what passcode was on the sticky note?', label: 'sticky-note passcode %a', fact: 'A sticky note says the passcode is %a. Underneath: "DO NOT TELL THE AGENT".' },
    { kind: 'code', q: 'The door asks for the vending machine code you definitely saw.', label: 'vending code %a', fact: 'The snack machine is taped with its repair code: %a. It still eats coins.' },
    { kind: 'code', q: 'Keypad. It wants the locker number the janitor mumbled.', label: 'locker number %a', fact: 'A janitor mutters: "locker %a, never again, locker %a". Suspicious, but noted.' },
    { kind: 'code', q: 'The door asks: what was the ticket number of the bug that fixes itself?', label: 'ticket %a', fact: 'A whiteboard reads: "Ticket %a: fixes itself. Do not touch. Do not look."' },
    { kind: 'code', q: 'The door asks for the wifi PIN from the framed poster.', label: 'wifi PIN %a', fact: 'A framed poster: "Wifi PIN %a. Please stop asking." It is signed by a plant.' },
    { kind: 'colour', q: 'The door asks: what colour was the mug on the desk?', label: 'the mug was %a', fact: 'A mug on the desk is %a. It says "world\'s okayest agent".' },
    { kind: 'colour', q: 'The door asks what colour the sofa in the quiet room was.', label: 'the sofa was %a', fact: 'A %a sofa sits here, facing a wall. It seems to like the wall.' },
    { kind: 'colour', q: 'The door asks: what colour was the rubber duck?', label: 'the duck was %a', fact: 'A %a rubber duck waits on a shelf. It has heard all my bugs.' },
    { kind: 'colour', q: 'The door demands the colour of the sign that said "wet floor".', label: 'the wet-floor sign was %a', fact: 'A %a "wet floor" sign stands on a perfectly dry floor.' },
    { kind: 'colour', q: 'The door asks what colour the emergency lever was.', label: 'the lever was %a', fact: 'A %a lever is marked "do not pull". I did not pull it. I only looked.' },
    { kind: 'name', q: 'The door asks: who is on the name tag?', label: 'the name tag said %a', fact: 'A name tag on a chair says "%a". The chair is not responding.' },
    { kind: 'name', q: 'The door asks for the name of the night-shift cat.', label: 'the cat is %a', fact: 'A cat named %a sleeps on a keyboard. It has merged something.' },
    { kind: 'name', q: 'Door: "Name the person who last deployed on a Friday."', label: 'the Friday deployer was %a', fact: 'A plaque: "%a, who deployed on a Friday. We remember. (We do not.)"' },
    { kind: 'name', q: 'The door asks who owns the fridge lunch labelled "MINE".', label: 'the lunch belongs to %a', fact: 'A lunch in the fridge is labelled "MINE - %a". It is three weeks old.' },
    { kind: 'name', q: 'The door asks the name of the plant that runs this office.', label: 'the plant is %a', fact: 'A plant named %a has a tiny badge reading "Director". It outranks me.' }
  ],
  RIDDLE_OPEN: ['The door accepts that. It does not explain why it asked.', 'Correct. The door opens, a little smugly.'],
  RIDDLE_WRONG: [
    'Wrong. The door sighs and bills me for it.',
    'Incorrect. The door charged tokens for my confidence.',
    'Not that. The door says it has heard worse, but not lately.',
    'The door rejects my answer and keeps the receipt.',
    'Nope. I said it with total confidence, which the door ignores.',
    'Wrong again, or wrong for the first time. Hard to tell from here.',
    'The door blinks slowly. That was an invoice, not a hint.',
    'Denied. The door suggests I check my notes. My notes suggest I check the door.'
  ],
  RIDDLE_FORGOT: 'I know I saw the answer. It was in a room I no longer remember.',
  SUMMARY: {
    rooms: ['no rooms', 'one room', 'two rooms', 'three rooms', 'four rooms', 'five rooms', 'six rooms'],
    kinds: { 1: 'a dead end', 2: 'a corridor', 3: 'a junction', 4: 'a hub' },
    kindsPlural: { 1: 'dead ends', 2: 'corridors', 3: 'junctions', 4: 'hubs' },
    heading: { n: 'north', e: 'east', s: 'south', w: 'west', none: 'in circles' },
    items: { key: 'a key', note: 'a note', coin: 'a coin', fragment: 'a task fragment', fact: 'a fact' },
    none: 'nothing worth keeping',
    template: 'Summary: %rooms (%kinds), heading %heading. Somewhere in there: %items. Exact details: dropped.'
  },
  COMPACT_DONE: ['Compacted. The summary is shorter and only slightly wrong.', 'Summarised. I kept the vibe and lost the numbers.'],
  COMPACT_USED: 'I already compacted on this floor. The summary is still warm.',
  COMPACT_NONE: 'Nothing to compact yet. I have barely had a thought.'
};
if (typeof module !== 'undefined' && module.exports) module.exports = CW_DATA;
else window.CWData = CW_DATA;

