// Game content (riddles, log lines, room types) lives here.
window.CWData = {
  PICKUP: {
    key: ['Got the key. I will obviously remember this.', 'A key. I am certain I know which door it opens.'],
    note: ['Noted: %l. I will obviously remember this.', 'Wrote down %l. My memory is excellent, for reference.'],
    coin: ['A coin. I will not lose track of this, statistically.', 'Coin acquired. Budget concerns resolved.'],
    fragment: ['Got a piece of the task (%l). It fits the rest, I assume.', 'Picked up %l. I remember the rest of the task fine.']
  },
  LOCKED: ['The exit is locked. I had a key for this. Somewhere.', 'Locked. I planned for that. The plan is in a room I no longer remember.'],
  KIND_NAME: { key: 'key', note: 'note', coin: 'coin', fragment: 'task fragment' }
};
