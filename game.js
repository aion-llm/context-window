// Rendering and input. Pure rules live in logic.js.
(function () {
  var screen = document.getElementById('screen');
  var log = document.getElementById('log');
  var inv = document.getElementById('inv');
  var memEl = document.getElementById('mem');
  var hud = document.getElementById('hud');
  var params = new URLSearchParams(location.search);
  var footer = document.querySelector('.status');
  var seedParam = parseInt(params.get('seed'), 10);
  var state = null;
  var dailyDate = null; // set while a daily run is on, so the share line can say so
  var screenMode = 'start'; // 'start', 'play' or 'ended'
  var best = 0;
  try { best = CW.bestFloor(localStorage.getItem(CW.BEST_KEY), null); } catch (err) { best = 0; }

  var share = document.getElementById('share');
  var shareText = document.getElementById('shareText');
  function todayUtc() { return new Date().toISOString().slice(0, 10); } // the only clock read: passed into pure logic
  function dailyNumber() { return CW.dailySeed(todayUtc()); }
  function copyShare() {
    var line = shareText.textContent;
    function fallback() {
      var r = document.createRange();
      r.selectNodeContents(shareText);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      say(ok ? CWData.COPIED : CWData.COPY_SELECTED);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(line).then(function () { say(CWData.COPIED); }, fallback);
    } else fallback();
  }
  document.getElementById('copy').addEventListener('click', copyShare);
  function newSeed() { return seedParam >= 0 ? seedParam : Math.floor(Math.random() * 1e6); }
  function readStats() { try { return JSON.parse(localStorage.getItem(CW.STATS_KEY)); } catch (err) { return null; } }
  function saveStats() {
    try { localStorage.setItem(CW.STATS_KEY, JSON.stringify(CW.mergeRun(readStats(), state))); } catch (err) { /* private mode: fine */ }
  }
  function saveBest() {
    best = CW.bestFloor(String(best), state);
    try { localStorage.setItem(CW.BEST_KEY, String(best)); } catch (err) { /* private mode: fine */ }
  }
  function notesText(notes) {
    var have = notes.filter(function (n) { return n !== null; });
    return have.length ? CWData.NOTES_HEAD + '\n' + notes.map(function (n, i) { return '  ' + (i + 1) + ': ' + (n === null ? '(empty)' : n); }).join('\n') : CWData.NOTES_NONE;
  }
  function begin(baseSeed, prev, daily) {
    dailyDate = daily ? todayUtc() : null;
    state = CW.freshSession(baseSeed, prev, { riddles: CWData.RIDDLES, pools: CWData.POOLS });
    screenMode = 'play';
    riddle = null; mem = null;
    footer.textContent = CWData.LEGEND_PLAY;
    share.hidden = true;
    document.querySelector('.title').textContent = 'agent@context-window: ~/floor-1';
    document.title = 'context-window \u00b7 floor 1/' + CW.MAX_FLOOR;
    draw();
    say((state.notes.some(function (n) { return n !== null; }) ? CWData.NOTES_LOG : 'I have read the task and fully understood it. Arrows or WASD to move.'));
  }
  function showStart() {
    screenMode = 'start';
    document.title = 'context-window';
    hud.textContent = 'best floor ' + best + ' | ' + CW.statsLine(readStats());
    screen.textContent = CWData.TITLE_ART + '\n\n' + CWData.START_TEXT;
    footer.textContent = CWData.LEGEND_START;
    share.hidden = true;
  }
  function showEnded() {
    screenMode = 'ended';
    document.title = (state.won ? 'context-window \u00b7 task done' : 'context-window \u00b7 session ended');
    if (!state.won) sfx('over');
    saveBest();
    hud.textContent = 'session ended | floor ' + state.floorNo + ' | best floor ' + best;
    screen.textContent = (state.won ? CWData.WIN_SCREEN : CWData.ENDED_SCREEN) + '\n\n' + notesText(state.memory) + '\n\nBest floor so far: ' + best + '.';
    shareText.textContent = CW.shareLine(state, dailyDate);
    share.hidden = false;
    footer.textContent = CWData.LEGEND_ENDED;
    say(state.won ? CWData.WIN : CWData.ENDED_LOG);
  }

  var MOVES = {
    ArrowUp: 'n', ArrowRight: 'e', ArrowDown: 's', ArrowLeft: 'w',
    w: 'n', d: 'e', s: 's', a: 'w', W: 'n', D: 'e', S: 's', A: 'w'
  };
  var NAMES = { n: 'north', e: 'east', s: 'south', w: 'west' };
  var WALL = ['That was a wall. I had planned for that.', 'Wall. Consistent with my model of walls.', 'No door there. The door was clearly a formatting issue.'];
  var STEP = ['I went %d. Confident it was the right call.', 'Moving %d. I have this fully under control.', 'Heading %d. I recall exactly why.', 'Going %d. This is the optimal route, probably.'];
  var FORGET = ['A room slipped out of my window. I remember it perfectly. (It is now a ?.)', 'I have no gaps in my memory. Something just turned into a ?.', 'Nothing was forgotten. One room is a ? for unrelated reasons.'];
  var wallN = 0;
  var riddle = null; // null, or { door, text } while a riddle door asks
  var mem = null; // null, or { slot: null|0..2 } while the memory file is open

  function draw() {
    screen.textContent = '';
    CW.renderView(state).split(/(\?)/).forEach(function (part) {
      if (part === '?') {
        var q = document.createElement('span');
        q.className = 'lost';
        q.textContent = '?';
        screen.appendChild(q);
      } else if (part) screen.appendChild(document.createTextNode(part));
    });
    var held = Object.keys(CW.remembered(state)).length;
    inv.textContent = 'notes in window: ' + (CW.inventory(state).map(function (e, i) {
      return (mem && mem.slot !== null ? (i + 1) + ':' : '') + '[' + CW.ITEM_GLYPH[e.kind] + '] ' + e.label;
    }).join('  ') || 'none') + (state.summaries.length ? '  | compacted: ' + state.summaries.join(' ') : '');
    memEl.textContent = (riddle ? 'RIDDLE DOOR: ' + riddle.door.q + '  ' + riddle.door.options.map(function (o, i) { return (i + 1) + '=' + o; }).join('  ') + '  | answer: ' + riddle.text + '_  | ' : '') + 'memory file: ' + state.memory.map(function (m, i) {
      return (i + 1) + '=' + (m === null ? '(empty)' : m);
    }).join('  ') + (mem ? (mem.slot === null
      ? '  | MEMORY OPEN: press 1-3 for a slot, m or Esc to close'
      : '  | slot ' + (mem.slot + 1) + ': press the number of an entry to write it (overwriting costs a turn)') : '');
    var hearts = '';
    for (var h = 0; h < CW.HEARTS; h++) hearts += h < state.hearts ? '\u2665' : '\u2661';
    hud.textContent = 'floor ' + state.floorNo + '/' + CW.MAX_FLOOR + ' | key ' + (state.hasKey ? 'yes' : 'no') + ' | task ' + (state.hasFragment ? 'yes' : 'no') + ' | patience ' + hearts + ' ' + state.hearts + '/' + CW.HEARTS + ' | tokens ' + state.tokens + ' | turn ' + state.turns +
      ' | window ' + held + '/' + state.windowSize + ' rooms | forgotten ' + CW.forgotten(state).length;
  }
  function pickupText(got) {
    return got.map(function (it) {
      if (it.kind === 'mimic') return ' ' + CW.pick(CWData.MIMIC, state.seed, state.turns).split('%k').join(it.looks === 'key' ? 'key' : 'note') + (state.dead ? ' ' + CWData.DEAD : '');
      if (it.kind === 'fact') return ' ' + it.text + ' I will obviously remember this. (Noted as: ' + it.label + '.)';
      var lines = CWData.PICKUP[it.kind];
      return ' ' + lines[state.turns % lines.length].replace('%l', it.label);
    }).join('');
  }
  function portalText(res) {
    if (res.portal === 'fragment') return ' ' + CWData.PORTAL_NEEDS_TASK;
    if (res.portal === 'won') return ' ' + CWData.WIN;
    if (res.portal === 'down') return ' ' + CWData.PORTAL_DOWN.replace('%n', res.floorNo).replace('%w', state.windowSize);
    return '';
  }
  function say(text) { log.textContent = text; }
  function sfx(name) { window.CWSound.play(name); }
  function endIfOver() { if (state.dead || state.won) { saveBest(); saveStats(); draw(); footer.textContent = CWData.LEGEND_OVER; say(log.textContent + ' ' + CWData.PRESS_ENTER); } }

  function step(dir) {
    if (state.won || state.dead) return;
    var before = CW.forgotten(state).length;
    var res = CW.move(state, dir);
    if (!res.moved && res.reason === 'riddle') {
      riddle = { door: res.door, dir: dir, text: '' };
      say(res.door.q + ' Type the answer or press 1-4, then Enter. Esc backs off.');
      draw();
      return;
    }
    if (!res.moved && res.reason === 'locked') { say(CWData.LOCKED[state.turns % CWData.LOCKED.length]); return; }
    if (!res.moved) { say(WALL[wallN++ % WALL.length]); return; }
    var quiet = !res.got.length && !res.portal;
    if (res.got.some(function (it) { return it.kind === 'mimic'; })) sfx('mimic');
    else if (res.portal === 'down' || res.portal === 'won') sfx('deploy');
    else if (res.got.length) sfx('item');
    else sfx('step');
    if (CW.forgotten(state).length > before) setTimeout(function () { sfx('forget'); }, 120);
    say(STEP[state.turns % STEP.length].replace('%d', NAMES[dir]) + ' (+' + res.cost + ' tokens)' +
      (quiet ? ' ' + CW.pick(CWData.LOG_LINES, state.seed, state.turns).split('%r').join(CW.roomType(state.seed, res.id).name) : '') +
      pickupText(res.got) + portalText(res) +
      (CW.forgotten(state).length > before ? ' ' + FORGET[state.turns % FORGET.length] : '') +
      (res.doorsForgotten ? ' A door I opened closed itself again. I never opened it. (I did.)' : ''));
    draw();
    document.querySelector('.title').textContent = 'agent@context-window: ~/floor-' + state.floorNo;
    document.title = 'context-window \u00b7 floor ' + state.floorNo + '/' + CW.MAX_FLOOR;
    endIfOver();
  }

  function memoryKey(key) {
    if (key === 'm' || key === 'M' || key === 'Escape') { mem = null; say('Memory file closed. Everything important is in there. Probably.'); draw(); return; }
    var n = parseInt(key, 10);
    if (mem.slot === null) {
      if (n >= 1 && n <= CW.MEMORY_SLOTS) { mem.slot = n - 1; say(CW.inventory(state).length ? 'Slot ' + n + ' selected. Pick an entry by number.' : 'Slot ' + n + ' selected, but I have nothing readable to write. I remember plenty, though.'); draw(); }
      return;
    }
    if (n >= 1 && n <= CW.inventory(state).length) {
      var res = CW.writeMemory(state, mem.slot, n - 1);
      say('Wrote "' + res.text + '" to slot ' + (mem.slot + 1) + ' (+' + res.cost + ' tokens' + (res.overwrote ? ', overwrote the old note, +1 turn' : '') + '). It will never be forgotten. Unlike rooms.');
      mem = null;
      draw();
    }
  }

  function riddleKey(e) {
    if (e.key === 'Escape') { riddle = null; say('I backed away from the door. Strategic.'); draw(); return; }
    if (e.key === 'Backspace') { riddle.text = riddle.text.slice(0, -1); draw(); return; }
    if (e.key === 'Enter') {
      var res = CW.answerDoor(state, riddle.door, riddle.text);
      var dir = riddle.dir;
      riddle = null;
      if (res.ok) { sfx('door'); say(CWData.RIDDLE_OPEN[state.turns % CWData.RIDDLE_OPEN.length]); step(dir); }
      else { sfx('wrong'); say(CW.pick(CWData.RIDDLE_WRONG, state.seed, state.turns) + ' (+' + res.cost + ' tokens) ' + CWData.RIDDLE_FORGOT); draw(); }
      return;
    }
    if (e.key.length === 1 && riddle.text.length < 24) { riddle.text += e.key; draw(); }
  }

  // On-screen buttons press the same keys as the keyboard.
  Array.prototype.forEach.call(document.querySelectorAll('#touch button'), function (b) {
    b.addEventListener('click', function () {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: b.getAttribute('data-key'), bubbles: true }));
      b.blur(); // so a hardware Enter goes to the game, not to this button again
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return; // never trap focus
    // A focused button keeps its own Enter/Space (the copy button, a tabbed-to touch button).
    if (e.target && e.target.closest && e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return;
    if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      say(window.CWSound.toggle() ? 'Sound off. The agent goes back to silently forgetting things.' : 'Sound on.');
      return;
    }
    if (screenMode === 'start') {
      if (e.key === '1') { e.preventDefault(); begin(newSeed(), null); }
      if (e.key === '2') { e.preventDefault(); begin(dailyNumber(), null, true); say(CWData.DAILY_LOG.replace('%d', todayUtc()) + ' ' + log.textContent); }
      return;
    }
    if (screenMode === 'ended') {
      if (e.key === '1') { e.preventDefault(); begin(newSeed(), state); }
      if (e.key === '2') { e.preventDefault(); begin(dailyNumber(), state, true); say(CWData.DAILY_LOG.replace('%d', todayUtc()) + ' ' + log.textContent); }
      if (e.key === 'c' || e.key === 'C') { e.preventDefault(); copyShare(); }
      return;
    }
    if (state.dead || state.won) {
      if (e.key === 'Enter') { e.preventDefault(); showEnded(); }
      return;
    }
    if (riddle) { e.preventDefault(); riddleKey(e); return; }
    if (mem) { e.preventDefault(); memoryKey(e.key); return; }
    if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      if (state.won) return;
      if (state.compactUsed) { say(CWData.COMPACT_USED); return; }
      var res = CW.compact(state);
      if (!res.done) { say(CWData.COMPACT_NONE); return; }
      say(CWData.COMPACT_DONE[state.turns % CWData.COMPACT_DONE.length] + ' (+' + res.cost + ' tokens, +1 turn) ' + res.summary.text);
      draw();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      say(CW.describeView(state));
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      mem = { slot: null };
      say('Opening the memory file. Three slots. I will use them wisely.');
      draw();
      return;
    }
    var dir = MOVES[e.key];
    if (!dir) return;
    e.preventDefault();
    step(dir);
  });

  if (seedParam >= 0) begin(seedParam, null);
  else { showStart(); say(CWData.START_LOG); }
})();
