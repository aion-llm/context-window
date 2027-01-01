// Rendering and input. Pure rules live in logic.js.
(function () {
  var screen = document.getElementById('screen');
  var log = document.getElementById('log');
  var inv = document.getElementById('inv');
  var hud = document.getElementById('hud');
  var params = new URLSearchParams(location.search);
  var seed = parseInt(params.get('seed'), 10);
  if (!(seed >= 0)) seed = Math.floor(Math.random() * 1e6);
  var state = CW.newGame(seed);

  var MOVES = {
    ArrowUp: 'n', ArrowRight: 'e', ArrowDown: 's', ArrowLeft: 'w',
    w: 'n', d: 'e', s: 's', a: 'w', W: 'n', D: 'e', S: 's', A: 'w'
  };
  var NAMES = { n: 'north', e: 'east', s: 'south', w: 'west' };
  var WALL = ['That was a wall. I had planned for that.', 'Wall. Consistent with my model of walls.', 'No door there. The door was clearly a formatting issue.'];
  var STEP = ['I went %d. Confident it was the right call.', 'Moving %d. I have this fully under control.', 'Heading %d. I recall exactly why.', 'Going %d. This is the optimal route, probably.'];
  var FORGET = ['A room slipped out of my window. I remember it perfectly. (It is now a ?.)', 'I have no gaps in my memory. Something just turned into a ?.', 'Nothing was forgotten. One room is a ? for unrelated reasons.'];
  var wallN = 0;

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
    inv.textContent = 'notes in window: ' + (CW.inventory(state).map(function (e) {
      return '[' + CW.ITEM_GLYPH[e.kind] + '] ' + e.label;
    }).join('  ') || 'none');
    hud.textContent = 'floor 1 | tokens ' + state.tokens + ' | turn ' + state.turns +
      ' | window ' + held + '/' + state.windowSize + ' rooms | forgotten ' + CW.forgotten(state).length;
  }
  function pickupText(got) {
    return got.map(function (it) {
      var lines = CWData.PICKUP[it.kind];
      return ' ' + lines[state.turns % lines.length].replace('%l', it.label);
    }).join('');
  }
  function say(text) { log.textContent = text; }

  function step(dir) {
    if (state.won) return;
    var before = CW.forgotten(state).length;
    var res = CW.move(state, dir);
    if (!res.moved && res.reason === 'locked') { say(CWData.LOCKED[state.turns % CWData.LOCKED.length]); return; }
    if (!res.moved) { say(WALL[wallN++ % WALL.length]); return; }
    say(STEP[state.turns % STEP.length].replace('%d', NAMES[dir]) + ' (+' + res.cost + ' tokens)' +
      pickupText(res.got) + (state.won ? ' Found the exit. I planned this.' : '') +
      (CW.forgotten(state).length > before ? ' ' + FORGET[state.turns % FORGET.length] : ''));
    draw();
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var dir = MOVES[e.key];
    if (!dir) return;
    e.preventDefault();
    step(dir);
  });

  draw();
  say('I have read the task and fully understood it. Arrows or WASD to move.');
})();
