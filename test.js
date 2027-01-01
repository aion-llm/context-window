// Run with: node test.js
var assert = require('assert');
var CW = require('./logic.js');

var passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }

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

console.log(passed + ' tests passed');
