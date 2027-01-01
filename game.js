// Rendering and input. Pure rules live in logic.js.
(function () {
  var screen = document.getElementById('screen');
  var log = document.getElementById('log');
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
  var wallN = 0;

  function draw() {
    screen.textContent = CW.renderView(state);
    hud.textContent = 'floor 1 | tokens ' + state.tokens + ' | turn ' + state.turns;
  }
  function say(text) { log.textContent = text; }

  function step(dir) {
    if (state.won) return;
    var res = CW.move(state, dir);
    if (!res.moved) { say(WALL[wallN++ % WALL.length]); return; }
    say(STEP[state.turns % STEP.length].replace('%d', NAMES[dir]) + ' (+' + res.cost + ' tokens)' +
      (state.won ? ' Found the exit. I planned this.' : ''));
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
