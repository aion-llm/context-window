// Pure game logic (no DOM). Works in browsers via window.CW and in Node via require.
(function (root) {
  'use strict';

  // Small seeded PRNG (mulberry32): same seed, same numbers.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var DIRS = {
    n: { dx: 0, dy: -1, opp: 's' },
    e: { dx: 1, dy: 0, opp: 'w' },
    s: { dx: 0, dy: 1, opp: 'n' },
    w: { dx: -1, dy: 0, opp: 'e' }
  };
  var DIR_KEYS = ['n', 'e', 's', 'w'];

  function shuffle(list, rand) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  // Build one floor: a grid of cells, a random spanning tree of rooms
  // (depth-first carving), then a few extra doors so it has loops.
  // Returns { width, height, rooms: [{id,x,y,doors:{n,e,s,w}}], start, exit }.
  function generateFloor(seed, opts) {
    opts = opts || {};
    var width = opts.width || 6;
    var height = opts.height || 5;
    var loops = opts.loops === undefined ? 3 : opts.loops;
    var rand = rng(seed);
    var rooms = [];
    var x, y;
    for (y = 0; y < height; y++) {
      for (x = 0; x < width; x++) {
        rooms.push({ id: y * width + x, x: x, y: y, doors: { n: false, e: false, s: false, w: false } });
      }
    }
    function at(px, py) {
      return px < 0 || py < 0 || px >= width || py >= height ? null : rooms[py * width + px];
    }
    function link(a, dir) {
      var d = DIRS[dir];
      var b = at(a.x + d.dx, a.y + d.dy);
      a.doors[dir] = true;
      b.doors[d.opp] = true;
    }

    var seen = {};
    var first = rooms[Math.floor(rand() * rooms.length)];
    var stack = [first];
    seen[first.id] = true;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var options = shuffle(DIR_KEYS.slice(), rand).filter(function (k) {
        var n = at(cur.x + DIRS[k].dx, cur.y + DIRS[k].dy);
        return n && !seen[n.id];
      });
      if (!options.length) { stack.pop(); continue; }
      var dir = options[0];
      link(cur, dir);
      var next = at(cur.x + DIRS[dir].dx, cur.y + DIRS[dir].dy);
      seen[next.id] = true;
      stack.push(next);
    }

    // Loops: open a few walls that are still closed.
    var tries = 0;
    while (loops > 0 && tries < 200) {
      tries++;
      var r = rooms[Math.floor(rand() * rooms.length)];
      var k = DIR_KEYS[Math.floor(rand() * 4)];
      if (!r.doors[k] && at(r.x + DIRS[k].dx, r.y + DIRS[k].dy)) {
        link(r, k);
        loops--;
      }
    }

    // Start at the first room; the exit is the farthest room by door count.
    var start = first.id;
    var dist = distances(rooms, start);
    var exit = start;
    rooms.forEach(function (room) { if (dist[room.id] > dist[exit]) exit = room.id; });
    return { width: width, height: height, rooms: rooms, start: start, exit: exit };
  }

  // Door-count distance from `from` to every room (BFS).
  function distances(rooms, from) {
    var width = 0;
    rooms.forEach(function (r) { if (r.x + 1 > width) width = r.x + 1; });
    var dist = {};
    dist[from] = 0;
    var queue = [from];
    while (queue.length) {
      var room = rooms[queue.shift()];
      DIR_KEYS.forEach(function (k) {
        if (!room.doors[k]) return;
        var id = (room.y + DIRS[k].dy) * width + (room.x + DIRS[k].dx);
        if (dist[id] === undefined) { dist[id] = dist[room.id] + 1; queue.push(id); }
      });
    }
    return dist;
  }

  // Every room reachable from the start through doors?
  function isConnected(floor) {
    var dist = distances(floor.rooms, floor.start);
    return Object.keys(dist).length === floor.rooms.length;
  }

  // Plain-text map for the terminal: '@' start, '>' exit, '#' rooms.
  function renderFloor(floor) {
    var lines = [];
    for (var y = 0; y < floor.height; y++) {
      var row = '', below = '';
      for (var x = 0; x < floor.width; x++) {
        var r = floor.rooms[y * floor.width + x];
        row += (r.id === floor.start ? '@' : r.id === floor.exit ? '>' : '#') + (r.doors.e ? '-' : ' ');
        below += (r.doors.s ? '|' : ' ') + ' ';
      }
      lines.push(row);
      if (y < floor.height - 1) lines.push(below);
    }
    return lines.join('\n');
  }

  // ---- Game state: movement and token cost ----

  // Tokens a room costs to enter: 20..59, fixed per (seed, room).
  function roomCost(seed, id) {
    return 20 + Math.floor(rng((seed * 131 + id * 7919) >>> 0)() * 40);
  }

  function newGame(seed, opts) {
    opts = opts || {};
    var floor = generateFloor(seed, opts);
    return {
      seed: seed,
      floor: floor,
      pos: floor.start,
      tokens: roomCost(seed, floor.start),
      turns: 0,
      history: [floor.start], // every room entered, oldest first
      windowSize: opts.windowSize || 12,
      won: false
    };
  }

  // Try to walk one step. Returns { moved, reason, cost }. Mutates state.
  function move(state, dir) {
    var d = DIRS[dir];
    var room = state.floor.rooms[state.pos];
    if (!d || !room.doors[dir]) return { moved: false, reason: 'wall', cost: 0 };
    var id = (room.y + d.dy) * state.floor.width + (room.x + d.dx);
    var cost = roomCost(state.seed, id);
    state.pos = id;
    state.tokens += cost;
    state.turns++;
    state.history.push(id);
    if (id === state.floor.exit) state.won = true;
    return { moved: true, id: id, cost: cost };
  }

  // Rooms currently held in the context window: the last `windowSize` entries.
  function remembered(state) {
    var ids = {};
    state.history.slice(-state.windowSize).forEach(function (id) { ids[id] = true; });
    return ids;
  }

  // Rooms you have been in but no longer remember: shown as '?'.
  function forgotten(state) {
    var inWindow = remembered(state);
    var out = [];
    var seen = {};
    state.history.forEach(function (id) {
      if (!inWindow[id] && !seen[id]) { seen[id] = true; out.push(id); }
    });
    return out.sort(function (a, b) { return a - b; });
  }

  // What the agent sees: '@' here, '>' a remembered exit, '#' a remembered
  // room with its doors, '?' a room it knows it visited but not what it held,
  // blank for rooms never entered.
  function renderView(state) {
    var floor = state.floor;
    var inWindow = remembered(state);
    var been = {};
    state.history.forEach(function (id) { been[id] = true; });
    var lines = [];
    for (var y = 0; y < floor.height; y++) {
      var row = '', below = '';
      for (var x = 0; x < floor.width; x++) {
        var r = floor.rooms[y * floor.width + x];
        var ch = ' ';
        if (r.id === state.pos) ch = '@';
        else if (inWindow[r.id]) ch = r.id === floor.exit ? '>' : '#';
        else if (been[r.id]) ch = '?';
        var known = inWindow[r.id];
        row += ch + (known && r.doors.e ? '-' : ' ');
        below += (known && r.doors.s ? '|' : ' ') + ' ';
      }
      lines.push(row);
      if (y < floor.height - 1) lines.push(below);
    }
    return lines.join('\n');
  }

  var api = { rng: rng, generateFloor: generateFloor, distances: distances, isConnected: isConnected, renderFloor: renderFloor,
    roomCost: roomCost, newGame: newGame, move: move, remembered: remembered, forgotten: forgotten, renderView: renderView };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CW = api;
})(typeof window !== 'undefined' ? window : this);
