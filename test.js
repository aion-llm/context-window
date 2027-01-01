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

test('reaching the exit wins', function () {
  var g = CW.newGame(5);
  var key = g.items.filter(function (i) { return i.kind === 'key'; })[0].room;
  bfsPath(g.floor, g.floor.start, key).forEach(function (d) { CW.move(g, d); });
  bfsPath(g.floor, key, g.floor.exit).forEach(function (d) { CW.move(g, d); });
  assert.strictEqual(g.pos, g.floor.exit);
  assert.ok(g.won);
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
  assert.ok(CW.move(g, last).moved);
  assert.ok(g.won);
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

console.log(passed + ' tests passed');
