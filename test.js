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
  bfsPath(g.floor, g.floor.start, g.floor.exit).forEach(function (d) { CW.move(g, d); });
  assert.strictEqual(g.pos, g.floor.exit);
  assert.ok(g.won);
});

console.log(passed + ' tests passed');
