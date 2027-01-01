// Run with: node test.js
var assert = require('assert');
var CW = require('./logic.js');

var passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }

// Shortest door path as a list of directions (test helper).
function bfsPath(floor, from, to) {
  var prev = {}; prev[from] = null;
  var q = [from];
  var DX = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
  while (q.length) {
    var id = q.shift();
    if (id === to) break;
    var r = floor.rooms[id];
    Object.keys(DX).forEach(function (k) {
      if (!r.doors[k]) return;
      var nid = (r.y + DX[k][1]) * floor.width + r.x + DX[k][0];
      if (!(nid in prev)) { prev[nid] = { from: id, dir: k }; q.push(nid); }
    });
  }
  var out = [];
  for (var c = to; prev[c]; c = prev[c].from) out.unshift(prev[c].dir);
  return out;
}

test('rng is deterministic per seed', function () {
  var a = CW.rng(42), b = CW.rng(42), c = CW.rng(43);
  var sa = [a(), a(), a()], sb = [b(), b(), b()];
  assert.deepStrictEqual(sa, sb);
  assert.notDeepStrictEqual(sa, [c(), c(), c()]);
});

test('same seed gives the same floor, different seeds differ', function () {
  assert.deepStrictEqual(CW.generateFloor(7), CW.generateFloor(7));
  assert.notDeepStrictEqual(CW.generateFloor(7), CW.generateFloor(8));
});

test('every floor is connected over 300 seeds and sizes', function () {
  for (var s = 0; s < 300; s++) {
    var f = CW.generateFloor(s, { width: 3 + (s % 5), height: 2 + (s % 4) });
    assert.ok(CW.isConnected(f), 'seed ' + s + ' not connected');
  }
});

test('doors are symmetric and never lead off the grid', function () {
  var f = CW.generateFloor(99);
  f.rooms.forEach(function (r) {
    if (r.doors.e) { assert.ok(r.x < f.width - 1); assert.ok(f.rooms[r.id + 1].doors.w); }
    if (r.doors.s) { assert.ok(r.y < f.height - 1); assert.ok(f.rooms[r.id + f.width].doors.n); }
    if (r.doors.w) assert.ok(r.x > 0);
    if (r.doors.n) assert.ok(r.y > 0);
  });
});

test('exit differs from start and is reachable', function () {
  var f = CW.generateFloor(5);
  assert.notStrictEqual(f.exit, f.start);
  assert.ok(CW.distances(f.rooms, f.start)[f.exit] > 0);
});

test('render draws one start and one exit', function () {
  var text = CW.renderFloor(CW.generateFloor(5));
  assert.strictEqual(text.split('@').length - 1, 1);
  assert.strictEqual(text.split('>').length - 1, 1);
});

test('moving through a door costs that room\'s tokens and counts a turn', function () {
  var g = CW.newGame(11);
  var start = g.tokens;
  var room = g.floor.rooms[g.pos];
  var dir = ['n', 'e', 's', 'w'].filter(function (k) { return room.doors[k]; })[0];
  var res = CW.move(g, dir);
  assert.ok(res.moved);
  assert.ok(res.cost >= 20 && res.cost < 60);
  assert.strictEqual(g.tokens, start + res.cost);
  assert.strictEqual(g.turns, 1);
  assert.strictEqual(g.history.length, 2);
});

test('walking into a wall does nothing and costs nothing', function () {
  var g = CW.newGame(11);
  var room = g.floor.rooms[g.pos];
  var dir = ['n', 'e', 's', 'w'].filter(function (k) { return !room.doors[k]; })[0];
  var before = JSON.stringify(g);
  assert.strictEqual(CW.move(g, dir).moved, false);
  assert.strictEqual(JSON.stringify(g), before);
});

test('room cost is stable per seed and room', function () {
  assert.strictEqual(CW.roomCost(3, 4), CW.roomCost(3, 4));
  var differs = false;
  for (var i = 0; i < 20; i++) if (CW.roomCost(3, i) !== CW.roomCost(3, 0)) differs = true;
  assert.ok(differs);
});

test('the portal needs the key and the task fragment, then takes you down', function () {
  var g = CW.newGame(5);
  g.items.forEach(function (i) { if (i.kind === 'fragment') i.taken = true; });
  g.hearts = 99;
  g.hasKey = true; g.hasFragment = false;
  var path = bfsPath(g.floor, g.floor.start, g.floor.exit);
  var last = path.pop();
  path.forEach(function (d) { CW.move(g, d); });
  var res = CW.move(g, last);
  assert.strictEqual(res.portal, 'fragment');
  assert.strictEqual(g.floorNo, 1);
  g.hasFragment = true;
  var back = { n: 's', s: 'n', e: 'w', w: 'e' }[last];
  CW.move(g, back);
  res = CW.move(g, last);
  assert.strictEqual(res.portal, 'down');
  assert.strictEqual(g.floorNo, 2);
  assert.strictEqual(g.hasKey, false);
  assert.strictEqual(g.hasFragment, false);
  assert.strictEqual(g.pos, g.floor.start);
});

test('the window shrinks by floor: 12, 10, 8, 7, 6', function () {
  assert.deepStrictEqual([1, 2, 3, 4, 5].map(CW.windowFor), [12, 10, 8, 7, 6]);
  [1, 2, 3, 4, 5].forEach(function (n, i) {
    assert.strictEqual(CW.newGame(9, { floor: n }).windowSize, CW.WINDOWS[i]);
  });
});

test('deeper floors have more rooms and stay connected', function () {
  var counts = [1, 2, 3, 4, 5].map(function (n) {
    var g = CW.newGame(11, { floor: n });
    assert.ok(CW.isConnected(g.floor));
    return g.floor.rooms.length;
  });
  for (var i = 1; i < counts.length; i++) assert.ok(counts[i] > counts[i - 1]);
});

test('descending keeps memory slots and coins, heals one heart up to the cap; the fifth portal wins', function () {
  var g = CW.newGame(3);
  g.memory[1] = 'kept'; g.hearts = 2; g.coins = 4;
  g.hasFragment = true; g.hasKey = true;
  CW.descend(g);
  assert.strictEqual(g.floorNo, 2);
  assert.deepStrictEqual([g.memory[1], g.hearts, g.coins, g.compactUsed, g.history.length], ['kept', 3, 4, false, 1]);
  assert.strictEqual(g.windowSize, 10);
  var w = CW.newGame(3, { floor: 5 });
  w.hasKey = true; w.hasFragment = true;
  var path = bfsPath(w.floor, w.floor.start, w.floor.exit);
  var res;
  // walk it with riddle doors opened and mimic hearts ignored
  path.forEach(function (d) { res = CW.move(w, d); if (res.reason === 'riddle') { CW.answerDoor(w, res.door, res.door.answer); res = CW.move(w, d); } w.hearts = 3; w.dead = false; });
  assert.strictEqual(res.portal, 'won');
  assert.ok(w.won);
  assert.strictEqual(w.floorNo, 5);
});

// A corridor of `len` rooms in a line, starting at the west end.
function lineGame(len, windowSize) {
  var g = CW.newGame(1, { width: len, height: 1, loops: 0, windowSize: windowSize });
  g.pos = 0; g.history = [0]; g.tokens = 0;
  return g;
}

test('window holds only the last N rooms entered', function () {
  var g = lineGame(20, 5);
  for (var i = 0; i < 9; i++) CW.move(g, 'e');
  var held = Object.keys(CW.remembered(g)).map(Number).sort(function (a, b) { return a - b; });
  assert.deepStrictEqual(held, [5, 6, 7, 8, 9]);
});

test('rooms that leave the window are forgotten, oldest first', function () {
  var g = lineGame(20, 5);
  for (var i = 0; i < 9; i++) CW.move(g, 'e');
  assert.deepStrictEqual(CW.forgotten(g), [0, 1, 2, 3, 4]);
  CW.move(g, 'e');
  assert.deepStrictEqual(CW.forgotten(g), [0, 1, 2, 3, 4, 5]);
});

test('nothing is forgotten until the window is full', function () {
  var g = lineGame(20, 12);
  for (var i = 0; i < 11; i++) CW.move(g, 'e');
  assert.deepStrictEqual(CW.forgotten(g), []);
});

test('going back into a forgotten room remembers it again', function () {
  var g = lineGame(20, 3);
  for (var i = 0; i < 6; i++) CW.move(g, 'e');
  assert.ok(CW.forgotten(g).indexOf(3) !== -1);
  CW.move(g, 'w'); CW.move(g, 'w'); CW.move(g, 'w');
  assert.ok(CW.forgotten(g).indexOf(3) === -1);
  assert.strictEqual(CW.remembered(g)[3], true);
});

test('view shows ? exactly for forgotten rooms, and never a forgotten exit or door', function () {
  var g = lineGame(10, 3);
  for (var i = 0; i < 9; i++) CW.move(g, 'e');
  var view = CW.renderView(g);
  assert.strictEqual(view.split('?').length - 1, CW.forgotten(g).length);
  assert.strictEqual(view.split('?').length - 1, 7);
  assert.strictEqual(view.split('@').length - 1, 1);
  assert.ok(view.indexOf('>') === -1 || CW.remembered(g)[g.floor.exit]);
  // forgotten rooms draw no doors: the first 7 cells are '? ' pairs
  assert.strictEqual(view.slice(0, 14), '? ? ? ? ? ? ? ');
});

test('unvisited rooms stay blank', function () {
  var g = CW.newGame(5);
  assert.strictEqual(CW.renderView(g).replace(/[\s@\-|]/g, ''), '');
});

function walkTo(g, room) {
  bfsPath(g.floor, g.pos, room).forEach(function (d) { CW.move(g, d); });
}

test('item placement is deterministic per seed', function () {
  assert.deepStrictEqual(CW.newGame(7).items, CW.newGame(7).items);
  assert.notDeepStrictEqual(CW.newGame(7).items, CW.newGame(8).items);
});

test('every floor has exactly one reachable key, none at start, key not at exit', function () {
  for (var s = 0; s < 200; s++) {
    var g = CW.newGame(s, { width: 3 + (s % 5), height: 2 + (s % 4) });
    var keys = g.items.filter(function (i) { return i.kind === 'key'; });
    assert.strictEqual(keys.length, 1, 'seed ' + s);
    assert.ok(keys[0].room !== g.floor.start && keys[0].room !== g.floor.exit);
    assert.ok(CW.distances(g.floor.rooms, g.floor.start)[keys[0].room] > 0);
    var rooms = g.items.map(function (i) { return i.room; });
    assert.strictEqual(new Set(rooms).size, rooms.length, 'one item per room');
    assert.ok(g.items.every(function (i) { return i.room !== g.floor.start; }));
  }
});

test('the exit stays locked until you hold the key', function () {
  var g = CW.newGame(5);
  var path = bfsPath(g.floor, g.pos, g.floor.exit);
  var last = path.pop();
  // place the player beside the exit without going through the lock
  var d = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[last];
  var ex = g.floor.rooms[g.floor.exit];
  g.pos = (ex.y - d[1]) * g.floor.width + (ex.x - d[0]);
  var tokens = g.tokens;
  var res = CW.move(g, last);
  assert.deepStrictEqual([res.moved, res.reason, g.tokens, g.won], [false, 'locked', tokens, false]);
  g.hasKey = true;
  var r2 = CW.move(g, last);
  assert.ok(r2.moved);
  assert.strictEqual(r2.portal, 'fragment'); // the key alone is not enough
  assert.ok(!g.won);
});

test('picking up notes a room-tied inventory entry, once', function () {
  var g = CW.newGame(5);
  var it = g.items[1];
  walkTo(g, it.room);
  var inv = CW.inventory(g);
  assert.ok(inv.some(function (e) { return e.label === it.label && e.room === it.room; }));
  var n = g.inventory.length;
  CW.pickUp(g);
  assert.strictEqual(g.inventory.length, n);
});

test('inventory entries vanish when their room leaves the window, and return when revisited', function () {
  var g = lineGame(20, 3);
  g.items = [{ kind: 'note', label: 'door code 123', room: 2, taken: false }];
  CW.move(g, 'e'); CW.move(g, 'e');
  assert.strictEqual(CW.inventory(g).length, 1);
  CW.move(g, 'e'); CW.move(g, 'e'); CW.move(g, 'e');
  assert.strictEqual(CW.inventory(g).length, 0);
  assert.strictEqual(g.inventory.length, 1);
  CW.move(g, 'w'); CW.move(g, 'w'); CW.move(g, 'w');
  assert.strictEqual(CW.inventory(g).length, 1);
});

test('a noted room shows its glyph while remembered, not once forgotten', function () {
  var g = lineGame(20, 3);
  g.items = [{ kind: 'coin', label: 'coin', room: 1, taken: false }];
  CW.move(g, 'e');
  CW.move(g, 'e');
  assert.ok(CW.renderView(g).indexOf('$') !== -1);
  CW.move(g, 'e'); CW.move(g, 'e');
  assert.ok(CW.renderView(g).indexOf('$') === -1);
});

test('memory slots start empty and a write stores the entry text and costs tokens only', function () {
  var g = lineGame(20, 12);
  g.items = [{ kind: 'note', label: 'door code 417', room: 1, taken: false }];
  CW.move(g, 'e');
  assert.deepStrictEqual(g.memory, [null, null, null]);
  var tokens = g.tokens, turns = g.turns;
  var res = CW.writeMemory(g, 1, 0);
  assert.deepStrictEqual([res.written, res.overwrote], [true, false]);
  assert.strictEqual(g.memory[1], 'door code 417');
  assert.strictEqual(g.tokens, tokens + CW.WRITE_COST);
  assert.strictEqual(g.turns, turns);
});

test('overwriting a slot costs a turn and tokens', function () {
  var g = lineGame(20, 12);
  g.items = [{ kind: 'note', label: 'door code 417', room: 1, taken: false }, { kind: 'coin', label: 'coin', room: 2, taken: false }];
  CW.move(g, 'e'); CW.move(g, 'e');
  CW.writeMemory(g, 0, 0);
  var tokens = g.tokens, turns = g.turns;
  var res = CW.writeMemory(g, 0, 1);
  assert.ok(res.overwrote);
  assert.strictEqual(g.memory[0], 'coin');
  assert.strictEqual(g.turns, turns + 1);
  assert.strictEqual(g.tokens, tokens + CW.WRITE_COST);
});

test('memory slots persist across forgetting; invalid writes change nothing', function () {
  var g = lineGame(20, 3);
  g.items = [{ kind: 'note', label: 'door code 417', room: 1, taken: false }];
  CW.move(g, 'e');
  CW.writeMemory(g, 2, 0);
  for (var i = 0; i < 6; i++) CW.move(g, 'e');
  assert.strictEqual(CW.inventory(g).length, 0);
  assert.strictEqual(g.memory[2], 'door code 417');
  var before = JSON.stringify(g);
  assert.strictEqual(CW.writeMemory(g, 2, 0).written, false); // nothing readable to write
  assert.strictEqual(CW.writeMemory(g, 5, 0).written, false);
  assert.strictEqual(JSON.stringify(g), before);
});

var D = require('./data.js');
function riddleGame(seed) { return CW.newGame(seed, { riddles: D.RIDDLES, pools: D.POOLS }); }

test('there are at least 30 riddles, each with a known kind', function () {
  assert.ok(D.RIDDLES.length >= 30);
  D.RIDDLES.forEach(function (r) {
    assert.ok(r.kind === 'code' || D.POOLS[r.kind].length >= 4);
    assert.ok(r.q && r.label.indexOf('%a') >= 0 && r.fact.indexOf('%a') >= 0);
  });
});

test('riddle doors appear, and each fact is reachable without crossing any riddle door', function () {
  var withDoors = 0;
  for (var s = 0; s < 200; s++) {
    var g = riddleGame(s);
    if (g.riddleDoors.length) withDoors++;
    var blocked = {};
    g.riddleDoors.forEach(function (d) { blocked[d.a + '-' + d.b] = true; });
    g.riddleDoors.forEach(function (d) {
      var fact = g.items.filter(function (it) { return it.kind === 'fact' && it.room === d.factRoom; })[0];
      assert.ok(fact, 'seed ' + s + ' fact item exists');
      assert.ok(fact.label.indexOf(d.answer) >= 0, 'fact shows the answer');
      assert.notStrictEqual(d.factRoom, g.floor.start);
      // walk from the start without opening doors: the fact room must be reachable
      var q = [g.floor.start], seen = {}; seen[g.floor.start] = true;
      while (q.length) {
        var r = g.floor.rooms[q.shift()];
        [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]].forEach(function (k) {
          if (!r.doors[k[0]]) return;
          var id = (r.y + k[2]) * g.floor.width + r.x + k[1];
          if (seen[id] || blocked[Math.min(id, r.id) + '-' + Math.max(id, r.id)]) return;
          seen[id] = true; q.push(id);
        });
      }
      assert.ok(seen[d.factRoom], 'seed ' + s + ' fact room reachable before the door');
      assert.ok(d.options.indexOf(d.answer) >= 0 && d.options.length === 4);
    });
  }
  assert.ok(withDoors > 150, 'most floors get a riddle door, got ' + withDoors);
});

test('no riddles given means no riddle doors and the old behaviour', function () {
  assert.deepStrictEqual(CW.newGame(7).riddleDoors, []);
});

test('a closed riddle door blocks the move; the right answer opens it; a wrong one costs tokens', function () {
  var g = riddleGame(7), d = g.riddleDoors[0];
  var from = g.floor.rooms[d.a], toId = d.b;
  var dir = from.doors.e && d.b === d.a + 1 ? 'e' : 's';
  g.pos = d.a;
  var tokens = g.tokens, turns = g.turns;
  var res = CW.move(g, dir);
  assert.strictEqual(res.moved, false);
  assert.strictEqual(res.reason, 'riddle');
  assert.strictEqual(g.tokens, tokens);
  var wrongInput = d.options.filter(function (o) { return o !== d.answer; })[0];
  var bad = CW.answerDoor(g, d, wrongInput);
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(g.tokens, tokens + CW.WRONG_COST);
  assert.strictEqual(g.turns, turns + 1);
  assert.strictEqual(d.open, false);
  var idx = d.options.indexOf(d.answer) + 1;
  assert.strictEqual(CW.answerDoor(g, d, String(idx)).ok, true); // pick by list number
  assert.strictEqual(d.open, true);
  assert.strictEqual(CW.move(g, dir).moved, true);
  assert.strictEqual(g.pos, toId);
});

test('typing the answer works, case and spaces ignored', function () {
  var g = riddleGame(11), d = g.riddleDoors[0];
  assert.strictEqual(CW.answerDoor(g, d, '  ' + d.answer.toUpperCase() + ' ').ok, true);
});

test('a picked-up fact is a note that fades with its room, and is not shown again once forgotten', function () {
  var g = riddleGame(7), d = g.riddleDoors[0];
  g.pos = d.factRoom;
  var got = CW.pickUp(g);
  assert.ok(got.some(function (it) { return it.kind === 'fact'; }));
  g.history.push(d.factRoom);
  assert.ok(CW.inventory(g).some(function (e) { return e.kind === 'fact'; }));
  // walk far away: the window moves on and the fact is gone from the inventory
  for (var i = 0; i < g.windowSize; i++) g.history.push(g.floor.start);
  assert.ok(!CW.inventory(g).some(function (e) { return e.kind === 'fact'; }));
  assert.deepStrictEqual(CW.pickUp(g), []); // already taken: never offered again
});

test('an unopened riddle door shows on the map of a known room', function () {
  var g = riddleGame(7), d = g.riddleDoors[0];
  g.pos = d.a; g.history.push(d.a);
  var view = CW.renderView(g);
  assert.ok(view.indexOf('=') >= 0 || view.indexOf(':') >= 0);
  d.open = true;
  var view2 = CW.renderView(g);
  assert.ok(view2.indexOf('=') < 0 && view2.indexOf(':') < 0);
});

function walkAround(g, n) {
  for (var i = 0; i < n; i++) {
    var r = g.floor.rooms[g.pos];
    var dirs = ['n', 'e', 's', 'w'].filter(function (k) { return r.doors[k]; });
    var moved = false;
    for (var j = 0; j < dirs.length && !moved; j++) {
      var res = CW.move(g, dirs[(i + j) % dirs.length]);
      moved = res.moved;
      if (res.reason === 'riddle') CW.answerDoor(g, res.door, res.door.answer);
    }
    if (g.won) g.won = false;
  }
}

test('compaction works once per floor and costs tokens and a turn', function () {
  var g = riddleGame(3);
  assert.strictEqual(CW.compact(g).reason, 'nothing'); // nothing to summarise yet
  walkAround(g, 8);
  var tokens = g.tokens, turns = g.turns;
  var res = CW.compact(g);
  assert.strictEqual(res.done, true);
  assert.strictEqual(g.tokens, tokens + CW.COMPACT_COST);
  assert.strictEqual(g.turns, turns + 1);
  assert.strictEqual(g.summaries.length, 1);
  var again = CW.compact(g);
  assert.strictEqual(again.done, false);
  assert.strictEqual(again.reason, 'used');
  assert.strictEqual(g.summaries.length, 1);
  assert.strictEqual(g.tokens, tokens + CW.COMPACT_COST);
});

test('the summary is deterministic and covers at most the last 6 rooms', function () {
  var a = riddleGame(5), b = riddleGame(5);
  walkAround(a, 9); walkAround(b, 9);
  var sa = CW.compact(a).summary, sb = CW.compact(b).summary;
  assert.deepStrictEqual(sa, sb);
  assert.ok(sa.rooms <= CW.COMPACT_ROOMS);
  assert.ok(/heading/.test(sa.text));
});

test('the summary drops the detail: no codes, colours or names from those rooms', function () {
  for (var s = 0; s < 60; s++) {
    var g = riddleGame(s);
    // visit every fact room so the answers were really seen, then summarise around them
    g.riddleDoors.forEach(function (d) { g.history.push(d.factRoom); g.pos = d.factRoom; CW.pickUp(g); });
    g.history.push(g.pos);
    var text = CW.compact(g).summary.text;
    g.riddleDoors.forEach(function (d) {
      assert.ok(text.indexOf(d.answer) < 0, 'seed ' + s + ' summary leaks ' + d.answer);
    });
    g.items.forEach(function (it) {
      assert.ok(text.indexOf(it.label) < 0, 'label leaked');
    });
    assert.ok(!/\d/.test(text), 'no digits at all in the summary: ' + text);
    D.POOLS.colour.forEach(function (c) { assert.ok(text.toLowerCase().indexOf(c) < 0, 'colour ' + c); });
    D.POOLS.name.forEach(function (n) { assert.ok(text.indexOf(n) < 0, 'name ' + n); });
  }
});

test('the summary keeps the gist: room kinds, heading and kinds of item', function () {
  var g = riddleGame(7);
  var d = g.riddleDoors[0];
  g.pos = d.factRoom; g.history.push(d.factRoom);
  CW.pickUp(g);
  var sum = CW.compact(g).summary;
  assert.ok(sum.items.indexOf('fact') >= 0);
  assert.ok(/a fact/.test(sum.text));
  assert.ok(/dead end|corridor|junction|hub/.test(sum.text));
});

test('after compaction, forgotten rooms still lose their detail; the summary stays', function () {
  var g = riddleGame(7), d = g.riddleDoors[0];
  g.pos = d.factRoom; g.history.push(d.factRoom);
  CW.pickUp(g);
  CW.compact(g);
  for (var i = 0; i < g.windowSize; i++) g.history.push(g.floor.start);
  assert.ok(!CW.inventory(g).some(function (e) { return e.kind === 'fact'; }));
  assert.strictEqual(g.summaries.length, 1);
  assert.ok(g.summaries[0].indexOf(d.answer) < 0);
});

test('a fresh game allows compaction again (per floor)', function () {
  var g = riddleGame(3);
  walkAround(g, 6); CW.compact(g);
  var g2 = riddleGame(4);
  assert.strictEqual(g2.compactUsed, false);
  walkAround(g2, 6);
  assert.strictEqual(CW.compact(g2).done, true);
});

test('opened riddle doors close again when their rooms leave the window', function () {
  var g = riddleGame(7), d = g.riddleDoors[0];
  d.open = true;
  g.history = [d.a, d.b];
  assert.strictEqual(CW.forgetDoors(g), 0);
  assert.strictEqual(d.open, true);
  var other = g.floor.rooms.map(function (r) { return r.id; }).filter(function (id) { return id !== d.a && id !== d.b; })[0];
  for (var i = 0; i < g.windowSize; i++) g.history.push(other);
  assert.ok(!CW.remembered(g)[d.a] && !CW.remembered(g)[d.b]);
  assert.strictEqual(CW.forgetDoors(g), 1);
  assert.strictEqual(d.open, false);
});

test('wrong-answer lines: 6+ variants, deterministic per seed and turn', function () {
  var data = require('./data.js');
  assert.ok(data.RIDDLE_WRONG.length >= 6);
  var seen = {};
  for (var t = 0; t < 60; t++) {
    var a = CW.pick(data.RIDDLE_WRONG, 7, t);
    assert.strictEqual(a, CW.pick(data.RIDDLE_WRONG, 7, t));
    seen[a] = true;
  }
  assert.ok(Object.keys(seen).length >= 6);
});

test('mimics are deterministic per seed and never replace the only key', function () {
  for (var seed = 1; seed <= 60; seed++) {
    var a = riddleGame(seed), b = riddleGame(seed);
    assert.deepStrictEqual(a.items, b.items);
    var mim = a.items.filter(function (i) { return i.kind === 'mimic'; });
    assert.ok(mim.length >= 1);
    assert.strictEqual(a.items.filter(function (i) { return i.kind === 'key'; }).length, 1);
    var rooms = {};
    a.items.forEach(function (i) { assert.ok(!rooms[i.room], 'one thing per room'); rooms[i.room] = true; });
    mim.forEach(function (m) { assert.ok(m.room !== a.floor.start && m.room !== a.floor.exit); });
  }
});

test('a mimic costs a heart and zero hearts ends the run', function () {
  var g = riddleGame(5), mims = g.items.filter(function (i) { return i.kind === 'mimic'; });
  assert.strictEqual(g.hearts, 3);
  mims.slice(0, 1).forEach(function (m) { g.pos = m.room; var got = CW.pickUp(g); assert.strictEqual(got[0].kind, 'mimic'); });
  assert.strictEqual(g.hearts, 2);
  assert.strictEqual(g.inventory.length, 0);
  assert.strictEqual(g.dead, false);
  var g2 = riddleGame(5); g2.hearts = 1;
  var m2 = g2.items.filter(function (i) { return i.kind === 'mimic'; })[0];
  g2.pos = m2.room; CW.pickUp(g2);
  assert.strictEqual(g2.hearts, 0);
  assert.strictEqual(g2.dead, true);
  assert.strictEqual(CW.move(g2, 'n').reason, 'dead');
});

test('a mimic looks like the real thing until its real twin room is remembered', function () {
  var g = riddleGame(5);
  var real = g.items.filter(function (i) { return i.kind === 'key'; })[0];
  // Once the real key is taken and its room is in the window, it shows as capital K.
  g.pos = real.room; g.history.push(real.room); CW.pickUp(g);
  g.pos = g.floor.start; g.history.push(g.floor.start);
  assert.ok(CW.renderView(g).indexOf('K') >= 0);
  for (var i = 0; i < g.windowSize; i++) g.history.push(g.floor.start);
  assert.ok(CW.renderView(g).indexOf('K') < 0, 'forgotten: no real cue');
});

test('a fresh session keeps exactly the memory slots and nothing else', function () {
  var old = CW.newGame(11, { riddles: [], pools: {} });
  old.memory = ['door code 123', null, 'key is north'];
  old.tokens = 999; old.hearts = 0; old.dead = true; old.hasKey = true; old.coins = 4; old.floorNo = 3;
  old.summaries.push('x');
  var g = CW.freshSession(12, old);
  assert.deepStrictEqual(g.notes, ['door code 123', null, 'key is north']);
  assert.deepStrictEqual(g.memory, g.notes);
  assert.notStrictEqual(g.memory, old.memory, 'a copy, not the same array');
  assert.strictEqual(g.floorNo, 1);
  assert.strictEqual(g.hearts, CW.HEARTS);
  assert.strictEqual(g.dead, false);
  assert.strictEqual(g.hasKey, false);
  assert.strictEqual(g.coins, 0);
  assert.deepStrictEqual(g.summaries, []);
  assert.deepStrictEqual(g.inventory, []);
  assert.strictEqual(g.baseSeed, 12);
  var first = CW.freshSession(5, null);
  assert.deepStrictEqual(first.notes, []);
  assert.deepStrictEqual(first.memory, [null, null, null]);
});

test('best-floor record uses its own key and never goes down', function () {
  assert.strictEqual(CW.BEST_KEY, 'context-window:best-floor');
  var g = CW.newGame(1, { riddles: [], pools: {} });
  g.floorNo = 3;
  assert.strictEqual(CW.bestFloor(null, g), 3);
  assert.strictEqual(CW.bestFloor('5', g), 5);
  assert.strictEqual(CW.bestFloor('junk', g), 3);
  assert.strictEqual(CW.bestFloor('2', null), 2);
});

test('daily seed is deterministic per date and differs across dates', function () {
  assert.strictEqual(CW.dailySeed('2027-01-01'), CW.dailySeed('2027-01-01'));
  var seen = {};
  for (var d = 1; d <= 28; d++) seen[CW.dailySeed('2027-02-' + (d < 10 ? '0' : '') + d)] = true;
  assert.strictEqual(Object.keys(seen).length, 28);
  assert.notStrictEqual(CW.dailySeed('2027-01-01'), CW.dailySeed('2027-01-02'));
  var s = CW.dailySeed('2027-01-01');
  assert.ok(s >= 0 && s < 1000000 && s === Math.floor(s));
  assert.ok(!/Date|Math\.random/.test(require('fs').readFileSync(__dirname + '/logic.js', 'utf8').replace(/\/\/.*$/gm, '')), 'pure logic never reads the clock');
});

test('share line format: floor, hearts left, rooms forgotten, mimics believed', function () {
  var g = CW.newGame(3, { riddles: [], pools: {} });
  g.floorNo = 4; g.hearts = 2;
  g.history = []; g.windowSize = 1;
  [0, 1, 2, 3].forEach(function (id) { g.history.push(id); });
  g.pos = 3;
  g.items = [{ kind: 'mimic', taken: true, room: 0 }, { kind: 'mimic', taken: false, room: 1 }];
  assert.strictEqual(CW.shareLine(g), 'context-window: floor 4, 2 hearts left, 3 rooms forgotten, 1 mimic believed');
  g.hearts = 1; g.history = [3];
  g.items = [];
  assert.strictEqual(CW.shareLine(g), 'context-window: floor 4, 1 heart left, 0 rooms forgotten, 0 mimics believed');
});

test('a daily run says so in the share line', function () {
  var g = CW.newGame(3);
  g.floorNo = 2; g.hearts = 3;
  assert.ok(/^context-window: floor 2,/.test(CW.shareLine(g)));
  assert.ok(/^context-window daily 2027-01-01: floor 2, 3 hearts left,/.test(CW.shareLine(g, '2027-01-01')));
});

test('share counts carry across floors', function () {
  var g = CW.newGame(3, { riddles: [], pools: {} });
  g.history = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  g.pos = g.floor.exit; g.hasKey = true; g.hasFragment = true;
  var lost = CW.forgotten(g).length;
  assert.ok(lost > 0);
  CW.descend(g);
  assert.strictEqual(g.floorNo, 2);
  assert.strictEqual(CW.roomsForgotten(g) >= lost, true);
  assert.ok(/ \d+ rooms? forgotten/.test(CW.shareLine(g)));
});

test('content: unique riddles (at least 30), unique log lines (at least 40), 6 room types with distinct glyphs and names', function () {
  var qs = {}; D.RIDDLES.forEach(function (r) { qs[r.q] = 1; assert.ok(r.label.indexOf('%a') >= 0 && r.fact.indexOf('%a') >= 0); });
  assert.strictEqual(Object.keys(qs).length, D.RIDDLES.length);
  ['code', 'colour', 'name'].forEach(function (k) { assert.ok(D.RIDDLES.filter(function (r) { return r.kind === k; }).length >= 8); });
  assert.ok(D.LOG_LINES.length >= 40);
  assert.strictEqual(new Set(D.LOG_LINES).size, D.LOG_LINES.length);
  D.LOG_LINES.forEach(function (l) { assert.ok(l.indexOf('%r') >= 0, l); });
  assert.strictEqual(D.ROOM_TYPES.length, 6);
  assert.strictEqual(new Set(D.ROOM_TYPES.map(function (t) { return t.glyph; })).size, 6);
  assert.strictEqual(new Set(D.ROOM_TYPES.map(function (t) { return t.name; })).size, 6);
  var reserved = '@>?=:-|#kKnN$fx!';
  D.ROOM_TYPES.forEach(function (t) { assert.ok(t.glyph.length === 1 && reserved.indexOf(t.glyph) < 0); });
});

test('room types are deterministic per seed and room, and all six appear', function () {
  var seen = {};
  for (var id = 0; id < 120; id++) {
    assert.strictEqual(CW.roomType(9, id), CW.roomType(9, id));
    seen[CW.roomType(9, id).glyph] = 1;
  }
  assert.strictEqual(Object.keys(seen).length, 6);
});

test('a remembered plain room shows its type glyph on the map', function () {
  var g = CW.newGame(12);
  g.items = [];
  var dir = ['n', 'e', 's', 'w'].filter(function (d) { return g.floor.rooms[g.pos].doors[d]; })[0];
  var from = g.pos;
  CW.move(g, dir);
  assert.notStrictEqual(g.pos, g.floor.exit);
  assert.ok(CW.renderView(g).indexOf(CW.roomType(g.seed, from).glyph) >= 0);
});

test('descending heals HEAL_ON_DEPLOY heart but never past the maximum', function () {
  var g = CW.newGame(3);
  g.hearts = 1;
  CW.descend(g);
  assert.strictEqual(g.hearts, Math.min(CW.HEARTS, 1 + CW.HEAL_ON_DEPLOY));
  g.hearts = CW.HEARTS;
  CW.descend(g);
  assert.strictEqual(g.hearts, CW.HEARTS);
});

test('mimics per floor follow the balance schedule', function () {
  CW.MIMICS.forEach(function (n, i) {
    var g = CW.newGame(21, { floor: i + 1 });
    assert.strictEqual(g.items.filter(function (it) { return it.kind === 'mimic'; }).length, n);
  });
});

test('balance: the bot wins roughly 25-40 percent of 200 seeded runs and is deterministic', function () {
  var bot = require('./tools/bot.js');
  var log = console.log; console.log = function () {};
  var a = bot.main(200), b = bot.main(200);
  console.log = log;
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.stuck, 0);
  assert.ok(a.wins / a.runs >= 0.25 && a.wins / a.runs <= 0.40, 'win rate ' + a.wins / a.runs);
});

// ---- Accessibility (reads the real files) ----
var fs = require('fs');
var css = fs.readFileSync('./style.css', 'utf8');
var html = fs.readFileSync('./index.html', 'utf8');
function lum(hex) {
  var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; }).map(function (v) {
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function cssVar(name) { return new RegExp('--' + name + ':(#[0-9a-fA-F]{6})').exec(css)[1]; }

test('amber palette contrast is at least 4.5:1 against every background it sits on', function () {
  var bg = cssVar('bg'), panel = cssVar('panel'), bar = cssVar('bar'), amber = cssVar('amber'), dim = cssVar('dim');
  [[amber, bg], [amber, panel], [amber, bar], [dim, bg], [dim, panel], [bg, amber]].forEach(function (p) {
    assert.ok(ratio(p[0], p[1]) >= 4.5, p[0] + ' on ' + p[1] + ' = ' + ratio(p[0], p[1]).toFixed(2));
  });
  assert.ok(Math.abs(ratio('#000000', '#ffffff') - 21) < 1e-9);
});

test('no dimmed text: forgotten rooms use the dim colour without opacity', function () {
  assert.ok(!/opacity\s*:\s*\.[0-9]/.test(css));
});

test('only the log is a live region, and it is polite', function () {
  var live = html.match(/aria-live="[a-z]+"/g) || [];
  assert.deepStrictEqual(live, ['aria-live="polite"']);
  assert.ok(/id="log"[^>]*aria-live="polite"/.test(html));
  assert.ok(!/aria-live=[^>]*assertive/.test(html));
});

test('touch controls: d-pad, memory, compact, shown only for coarse pointers, reduced motion honoured', function () {
  ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'm', 'c'].forEach(function (k) {
    assert.ok(html.indexOf('data-key="' + k + '"') >= 0, k);
  });
  assert.ok(/\.touch \{ display:none; \}/.test(css));
  var m = css.match(/@media \(pointer: coarse\) \{[\s\S]*?\n\}/);
  assert.ok(m && /\.touch \{ display:flex/.test(m[0]));
  assert.ok(/prefers-reduced-motion: reduce[\s\S]*animation:none/.test(css));
  assert.ok(/button:focus-visible/.test(css));
  (html.match(/<button[^>]*data-key="[^"]*"[^>]*>[^<]*/g) || []).forEach(function (b) {
    assert.ok(/aria-label=/.test(b) || />\s*[^<\s]/.test(b), 'button has a name: ' + b);
  });
});

test('describeView reads the map aloud without leaking what the map hides', function () {
  var D = require('./data.js');
  var s = CW.newGame(5, { riddles: D.RIDDLES, pools: D.POOLS });
  var text = CW.describeView(s);
  assert.ok(/^In a [a-z ]+ on floor 1\. Exits: /.test(text), text);
  var here = s.floor.rooms[s.pos];
  var exits = ['n', 'e', 's', 'w'].filter(function (k) { return here.doors[k]; });
  assert.strictEqual((text.match(/(north|east|south|west): /g) || []).length, exits.length);
  assert.ok(!/DEPLOY|key|fragment/.test(text.replace(/something that looks like a (key|note)/g, '')), text);
  // walk away and the first room turns into a forgotten room once it leaves the window
  var path = bfsPath(s.floor, s.pos, s.floor.rooms.map(function (r) { return r.id; }).filter(function (id) { return id !== s.pos && id !== s.floor.exit; })[0]);
  s.windowSize = 1;
  var first = s.pos;
  path.forEach(function (d) { var r = CW.move(s, d); if (!r.moved && r.reason === 'riddle') { r.door.open = true; CW.move(s, d); } });
  assert.ok(CW.forgotten(s).indexOf(first) !== -1);
  assert.ok(/a room I have forgotten|riddle door|unexplored/.test(CW.describeView(s)));
});
test('the r key is documented in the legend', function () {
  assert.ok(/r read out the room/.test(require('./data.js').LEGEND_PLAY));
});

test('lifetime record: runs, wins, deepest floor, and junk in storage is ignored', function () {
  var g = CW.newGame(3);
  g.floorNo = 3; g.won = false;
  var a = CW.mergeRun(null, g);
  assert.deepStrictEqual([a.runs, a.wins, a.deepest], [1, 0, 3]);
  g.floorNo = 5; g.won = true;
  var b = CW.mergeRun(a, g);
  assert.deepStrictEqual([b.runs, b.wins, b.deepest], [2, 1, 5]);
  g.floorNo = 1; g.won = false;
  assert.strictEqual(CW.mergeRun(b, g).deepest, 5);
  var junk = CW.mergeRun({ runs: 'x', wins: -3, deepest: NaN, rooms: 1e12 }, g);
  assert.deepStrictEqual([junk.runs, junk.wins, junk.deepest, junk.rooms], [1, 0, 1, 0]);
  assert.strictEqual(CW.statsLine(null), 'no sessions yet');
  assert.ok(/^2 sessions, 1 win, deepest floor 5, \d+ rooms forgotten in all$/.test(CW.statsLine(b)), CW.statsLine(b));
  assert.notStrictEqual(CW.STATS_KEY, CW.BEST_KEY);
});

test('sound: every event has sane tones, v is in the legend, and Node never touches storage', function () {
  var S = require('./sound.js');
  ['step', 'item', 'mimic', 'door', 'wrong', 'forget', 'deploy', 'over'].forEach(function (e) {
    assert.ok(S.names().indexOf(e) !== -1, e);
    S.tones(e).forEach(function (x) { assert.ok(x[0] >= 100 && x[0] <= 2000 && x[1] > 0 && x[1] < 1 && x[2] >= 0, e); });
  });
  assert.deepStrictEqual(S.tones('nothing'), []);
  assert.strictEqual(S.isMuted(), false);
  assert.ok(/v sound on\/off/.test(require('./data.js').LEGEND_PLAY));
  var html = require('fs').readFileSync(__dirname + '/index.html', 'utf8');
  assert.ok(/<script src="sound.js"><\/script>/.test(html));
});

console.log(passed + ' tests passed');
