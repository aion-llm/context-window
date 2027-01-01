// Balance bot: plays seeded runs with a simple policy and prints the win rate.
// Usage: node tools/bot.js [runs]      (default 200; node only, never shipped to the browser)
//
// Policy: explore toward the nearest unvisited room (skipping rooms that glimpse as a note,
// and preferring a glimpsed key while keyless), pick up the key and the task fragment, then
// walk to the DEPLOY portal. When it picks up a fact and a riddle door is still closed it
// writes the fact to memory; at a door it answers from memory or the readable inventory,
// and otherwise guesses. It never compacts and cannot tell a mimic from a real item.
var CW = require('../logic.js');
var D = require('../data.js');

var DIRS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

function neighbours(state, id) {
  var f = state.floor, r = f.rooms[id], out = [];
  Object.keys(DIRS).forEach(function (k) {
    if (r.doors[k]) out.push({ dir: k, id: (r.y + DIRS[k][1]) * f.width + r.x + DIRS[k][0] });
  });
  return out;
}

// First step of the shortest path from `from` to any room passing `goal` (or null).
function firstStep(state, from, goal, noExit) {
  var prev = {}; prev[from] = null;
  var q = [from];
  while (q.length) {
    var id = q.shift();
    if (id !== from && goal(id)) {
      var c = id, step = null;
      while (prev[c] !== null) { step = { dir: prev[c].dir, id: c }; c = prev[c].from; }
      return step;
    }
    neighbours(state, id).forEach(function (n) {
      if (noExit && n.id === state.floor.exit) return; // the exit is locked without the key
      if (!(n.id in prev)) { prev[n.id] = { from: id, dir: n.dir }; q.push(n.id); }
    });
  }
  return null;
}

// What a neighbouring room looks like through the door: 'key', 'note' or ''.
function glimpse(state, id) {
  var g = '';
  state.items.forEach(function (it) {
    if (it.taken || it.room !== id) return;
    var look = it.kind === 'mimic' ? it.looks : it.kind;
    if (look === 'key' || look === 'note') g = look;
  });
  return g;
}

function answerFor(state, door) {
  var texts = state.memory.filter(Boolean).concat(CW.inventory(state).map(function (e) { return e.label; }));
  for (var i = 0; i < door.options.length; i++) {
    var opt = door.options[i].toLowerCase();
    if (texts.some(function (t) { return (' ' + t.toLowerCase() + ' ').indexOf(' ' + opt + ' ') >= 0; })) return door.options[i];
  }
  return null;
}

function remember(state) {
  var closed = state.riddleDoors.some(function (d) { return !d.open; });
  if (!closed) return;
  var list = CW.inventory(state);
  for (var i = 0; i < list.length; i++) {
    if (list[i].kind !== 'fact' || state.memory.indexOf(list[i].label) >= 0) continue;
    var slot = state.memory.indexOf(null);
    if (slot < 0) slot = state.turns % CW.MEMORY_SLOTS;
    CW.writeMemory(state, slot, i);
  }
}

function play(seed, opts) {
  var state = CW.freshSession(seed, null, Object.assign({ riddles: D.RIDDLES, pools: D.POOLS }, opts || {}));
  var visited = {}, floorNo = 1;
  visited[state.pos] = true;
  for (var guard = 0; guard < 4000 && !state.dead && !state.won; guard++) {
    if (state.floorNo !== floorNo) { floorNo = state.floorNo; visited = {}; visited[state.pos] = true; }
    var ready = state.hasKey && state.hasFragment;
    var exit = state.floor.exit;
    var step;
    if (ready) step = firstStep(state, state.pos, function (id) { return id === exit; });
    else {
      var adj = neighbours(state, state.pos);
      var wantKey = !state.hasKey && adj.filter(function (n) { return !visited[n.id] && glimpse(state, n.id) === 'key'; })[0];
      step = wantKey || firstStep(state, state.pos, function (id) { return !visited[id] && id !== exit && glimpse(state, id) !== 'note'; }, true)
        || firstStep(state, state.pos, function (id) { return !visited[id] && id !== exit; }, true)
        || firstStep(state, state.pos, function (id) { return id === exit; });
    }
    if (!step) break;
    var res = CW.move(state, step.dir);
    if (!res.moved && res.reason === 'riddle') {
      var tried = res.door.tried || (res.door.tried = []);
      var ans = answerFor(state, res.door);
      if (!ans || tried.indexOf(ans) >= 0) ans = res.door.options.filter(function (o) { return tried.indexOf(o) < 0; })[0];
      tried.push(ans); // never repeat a wrong answer at the same door (stale notes can match)
      CW.answerDoor(state, res.door, ans);
      if (res.door.open) tried.length = 0; // a door that forgets it was opened asks again
      continue;
    }
    if (!res.moved) break;
    visited[state.pos] = true;
    remember(state);
  }
  return { won: state.won, floor: state.floorNo, hearts: state.hearts, turns: state.turns };
}

function main(runs) {
  var wins = 0, floors = 0, hearts = 0, stuck = 0;
  for (var s = 1; s <= runs; s++) {
    var r = play(s);
    if (r.won) wins++;
    floors += r.floor;
    hearts += r.hearts;
    if (!r.won && r.hearts > 0) stuck++;
  }
  console.log('runs ' + runs + ' | win rate ' + (100 * wins / runs).toFixed(1) + '% | average floor reached ' + (floors / runs).toFixed(2) +
    ' | average hearts left ' + (hearts / runs).toFixed(2) + ' | stuck ' + stuck);
  return { wins: wins, runs: runs, avgFloor: floors / runs, stuck: stuck };
}

if (require.main === module) main(parseInt(process.argv[2], 10) || 200);
module.exports = { play: play, main: main };
