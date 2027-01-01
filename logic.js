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

  // Room type (glyph and name from data.js): fixed per (seed, room), flavour only.
  function roomType(seed, id) {
    var types = getData().ROOM_TYPES;
    return types[Math.floor(rng((seed * 257 + id * 104729 + 11) >>> 0)() * types.length)];
  }

  // ---- Items: a key, notes, coins, a task fragment ----

  var ITEM_GLYPH = { key: 'k', note: 'n', coin: '$', fragment: 'f', fact: '!', mimic: 'x' };
  var HEARTS = 3;
  // Balance knobs (see tools/bot.js): mimics per floor, and patience regained on each DEPLOY.
  var MIMICS = [1, 1, 1, 2, 3];
  var HEAL_ON_DEPLOY = 1;
  var COLOURS = ['red', 'blue', 'green', 'grey', 'violet'];

  // Scatter items over rooms other than the start (deterministic per seed).
  // Exactly one key, never in the exit room; every room is reachable, so the key is too.
  function placeItems(seed, floor) {
    var rand = rng((seed * 2654435761 + 17) >>> 0);
    var pool = floor.rooms.filter(function (r) { return r.id !== floor.start; }).map(function (r) { return r.id; });
    shuffle(pool, rand);
    var kinds = ['key', 'note', 'note', 'coin', 'coin', 'coin', 'fragment'];
    var items = [];
    kinds.forEach(function (kind) {
      var idx = 0;
      if (kind === 'key') while (pool[idx] === floor.exit && idx < pool.length - 1) idx++;
      var room = pool.splice(idx, 1)[0];
      if (room === undefined) return;
      var label;
      if (kind === 'key') label = COLOURS[Math.floor(rand() * COLOURS.length)] + ' key';
      else if (kind === 'note') label = 'door code ' + (100 + Math.floor(rand() * 900));
      else if (kind === 'coin') label = 'coin';
      else label = 'task fragment ' + (1 + Math.floor(rand() * 9));
      items.push({ kind: kind, label: label, room: room, taken: false });
    });
    return items;
  }

  // Mimics: decoys that look like a key or a note. They sit in rooms with nothing else
  // (never the start or the exit), so the only real key is never replaced. Appended to
  // `items` after the real ones; deterministic per seed.
  function placeMimics(seed, floor, items, count) {
    count = count === undefined ? 2 : count;
    var rand = rng((seed * 69069 + 3) >>> 0);
    var used = {};
    items.forEach(function (it) { used[it.room] = true; });
    var pool = floor.rooms.map(function (r) { return r.id; }).filter(function (id) {
      return id !== floor.start && id !== floor.exit && !used[id];
    });
    shuffle(pool, rand);
    var out = [];
    for (var i = 0; i < count && i < pool.length; i++) {
      var looks = i % 2 === 0 ? 'key' : 'note';
      var label = looks === 'key' ? COLOURS[Math.floor(rand() * COLOURS.length)] + ' key' : 'door code ' + (100 + Math.floor(rand() * 900));
      out.push({ kind: 'mimic', looks: looks, label: label, room: pool[i], taken: false });
    }
    out.forEach(function (m) { items.push(m); });
    return out;
  }

  // The inventory you can still read: entries whose room is in the window.
  function inventory(state) {
    var inWindow = remembered(state);
    return state.inventory.filter(function (e) { return inWindow[e.room]; });
  }

  // Pick up whatever lies in the current room. Returns the items taken.
  function pickUp(state) {
    var got = [];
    state.items.forEach(function (it) {
      if (!it.taken && it.room === state.pos) {
        it.taken = true;
        if (it.kind === 'mimic') {
          state.hearts--;
          if (state.hearts <= 0) state.dead = true;
          got.push(it);
          return;
        }
        state.inventory.push({ kind: it.kind, label: it.label, room: it.room });
        if (it.kind === 'key') state.hasKey = true;
        if (it.kind === 'fragment') state.hasFragment = true;
        if (it.kind === 'coin') state.coins++;
        got.push(it);
      }
    });
    return got;
  }

  // ---- Memory file: 3 slots that survive forgetting ----

  var MEMORY_SLOTS = 3;
  var WRITE_COST = 12;

  // Write the inventory entry `entry` (index into CW.inventory(state), i.e. what you can
  // still read) into slot 0..2. Overwriting a used slot costs a turn as well as tokens.
  function writeMemory(state, slot, entry) {
    var list = inventory(state);
    if (!(slot >= 0 && slot < MEMORY_SLOTS) || !list[entry]) return { written: false, reason: 'nothing' };
    var overwrote = state.memory[slot] !== null;
    state.memory[slot] = list[entry].label;
    state.tokens += WRITE_COST;
    if (overwrote) state.turns++;
    return { written: true, overwrote: overwrote, cost: WRITE_COST, text: state.memory[slot] };
  }

  // ---- Riddle doors: a door that wants a fact you saw in an earlier room ----

  var WRONG_COST = 20;

  function edgeKey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }

  // Door-count distance from `from`, not passing any edge in `blocked` ({key: true}).
  function reachDist(floor, from, blocked) {
    var dist = {};
    dist[from] = 0;
    var queue = [from];
    while (queue.length) {
      var room = floor.rooms[queue.shift()];
      DIR_KEYS.forEach(function (k) {
        if (!room.doors[k]) return;
        var id = (room.y + DIRS[k].dy) * floor.width + (room.x + DIRS[k].dx);
        if (blocked[edgeKey(room.id, id)] || dist[id] !== undefined) return;
        dist[id] = dist[room.id] + 1;
        queue.push(id);
      });
    }
    return dist;
  }

  // Put up to `count` riddle doors on bridges of the floor. Each gets a fact item in a
  // room you can reach from the start WITHOUT crossing any riddle door, a few rooms before
  // the door. `riddles` is the RIDDLES list and `pools` the name/colour pools (data.js).
  // Fact items are appended to `items`. Returns the doors.
  function placeRiddleDoors(seed, floor, items, riddles, pools, count) {
    var doors = [];
    if (!riddles || !riddles.length) return doors;
    count = count === undefined ? 2 : count;
    var rand = rng((seed * 40503 + 91) >>> 0);
    var edges = [];
    floor.rooms.forEach(function (r) {
      if (r.doors.e) edges.push([r.id, r.id + 1]);
      if (r.doors.s) edges.push([r.id, r.id + floor.width]);
    });
    shuffle(edges, rand);
    var order = shuffle(riddles.map(function (_, i) { return i; }), rand);
    var blocked = {};
    edges.forEach(function (e) {
      if (doors.length >= count) return;
      var trial = {};
      Object.keys(blocked).forEach(function (k) { trial[k] = true; });
      trial[edgeKey(e[0], e[1])] = true;
      var dist = reachDist(floor, floor.start, trial);
      var reach = Object.keys(dist).length;
      if (reach === floor.rooms.length || reach < 4) return; // not a bridge, or too small
      if (dist[e[0]] === undefined && dist[e[1]] === undefined) return;
      if (doors.some(function (d) { return dist[d.factRoom] === undefined; })) return;
      var near = dist[e[0]] !== undefined ? e[0] : e[1];
      var nearDist = reachDist(floor, near, trial);
      var taken = {};
      items.forEach(function (it) { taken[it.room] = true; });
      var cands = Object.keys(dist).map(Number).filter(function (id) {
        return id !== floor.start && id !== e[0] && id !== e[1] && !taken[id];
      });
      var preferred = cands.filter(function (id) { return nearDist[id] >= 2 && nearDist[id] <= 5; });
      if (preferred.length) cands = preferred;
      if (!cands.length) return;
      cands.sort(function (a, b) { return a - b; });
      var factRoom = cands[Math.floor(rand() * cands.length)];
      var riddle = riddles[order[doors.length % order.length]];
      var answer, options;
      if (riddle.kind === 'code') {
        var codes = [];
        while (codes.length < 4) {
          var c = String(100 + Math.floor(rand() * 900));
          if (codes.indexOf(c) < 0) codes.push(c);
        }
        options = codes;
      } else {
        options = shuffle(pools[riddle.kind].slice(), rand).slice(0, 4);
      }
      answer = options[Math.floor(rand() * 4)];
      blocked = trial;
      var fill = function (t) { return t.split('%a').join(answer); };
      items.push({ kind: 'fact', label: fill(riddle.label), text: fill(riddle.fact), room: factRoom, taken: false });
      doors.push({ a: Math.min(e[0], e[1]), b: Math.max(e[0], e[1]), q: riddle.q, options: options, answer: answer, factRoom: factRoom, open: false });
    });
    return doors;
  }

  function doorBetween(state, a, b) {
    var list = state.riddleDoors || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].a === Math.min(a, b) && list[i].b === Math.max(a, b)) return list[i];
    }
    return null;
  }

  // Answer a riddle door with typed text or an option number "1".."4". A wrong answer costs
  // tokens and a turn; a right one opens the door for good.
  function answerDoor(state, door, input) {
    if (door.open) return { ok: true, opened: false };
    var text = String(input === undefined ? '' : input).trim();
    if (/^[1-9]$/.test(text) && door.options[Number(text) - 1] !== undefined) text = door.options[Number(text) - 1];
    if (text.toLowerCase() === door.answer.toLowerCase()) {
      door.open = true;
      return { ok: true, opened: true };
    }
    state.tokens += WRONG_COST;
    state.turns++;
    return { ok: false, cost: WRONG_COST };
  }

  // ---- Compaction: one lossy line about the last 6 rooms, once per floor ----

  var COMPACT_ROOMS = 6;
  var COMPACT_COST = 25;

  function getData() {
    if (typeof module !== 'undefined' && module.exports) return require('./data.js');
    return root.CWData;
  }

  // Deterministic summary of the given room ids (oldest first). It keeps only the kind of
  // each room (by door count), the overall heading and which KINDS of item were about.
  // Codes, colours, names and labels are never read: that detail is lost on purpose.
  function summarize(state, ids) {
    var W = getData().SUMMARY;
    var rooms = state.floor.rooms;
    var kinds = {};
    ids.forEach(function (id) {
      var n = DIR_KEYS.filter(function (k) { return rooms[id].doors[k]; }).length;
      kinds[n] = (kinds[n] || 0) + 1;
    });
    var kindText = [1, 2, 3, 4].filter(function (n) { return kinds[n]; }).map(function (n) {
      return kinds[n] === 1 ? W.kinds[n] : W.rooms[kinds[n]].replace(' rooms', '') + ' ' + W.kindsPlural[n];
    }).join(', ');
    var a = rooms[ids[0]], b = rooms[ids[ids.length - 1]];
    var dx = b.x - a.x, dy = b.y - a.y, heading = 'none';
    if (dx || dy) heading = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
    var inSet = {};
    ids.forEach(function (id) { inSet[id] = true; });
    var seenKinds = [];
    state.items.forEach(function (it) {
      if (it.taken && inSet[it.room] && seenKinds.indexOf(it.kind) < 0) seenKinds.push(it.kind);
    });
    var itemText = seenKinds.length ? seenKinds.map(function (k) { return W.items[k]; }).join(', ') : W.none;
    var text = W.template.replace('%rooms', W.rooms[ids.length] || (ids.length + ' rooms'))
      .replace('%kinds', kindText).replace('%heading', W.heading[heading]).replace('%items', itemText);
    return { text: text, rooms: ids.length, heading: heading, kinds: kinds, items: seenKinds };
  }

  // Compact the last 6 rooms you entered into one summary line kept in state.summaries
  // (it never fades). Once per floor. Costs tokens and a turn.
  function compact(state) {
    if (state.compactUsed) return { done: false, reason: 'used' };
    if (state.history.length < 2) return { done: false, reason: 'nothing' };
    var ids = state.history.slice(-COMPACT_ROOMS);
    var sum = summarize(state, ids);
    state.compactUsed = true;
    state.summaries.push(sum.text);
    state.tokens += COMPACT_COST;
    state.turns++;
    return { done: true, summary: sum, cost: COMPACT_COST };
  }

  // Deterministic line choice from a list: same (seed, turn) gives the same line.
  function pick(list, seed, turn) {
    return list[Math.floor(rng(((seed >>> 0) * 31 + (turn >>> 0) * 977 + 5) >>> 0)() * list.length)];
  }

  // Riddle doors you opened forget they were opened once neither of their rooms is in the window.
  function forgetDoors(state) {
    var inWindow = remembered(state);
    var closed = 0;
    (state.riddleDoors || []).forEach(function (d) {
      if (d.open && !inWindow[d.a] && !inWindow[d.b]) { d.open = false; closed++; }
    });
    return closed;
  }

  // Floors: the window shrinks on deeper floors; a floor has more rooms; win after floor 5.
  var WINDOWS = [12, 10, 8, 7, 6];
  var MAX_FLOOR = 5;
  function windowFor(floorNo) { return WINDOWS[Math.min(Math.max(floorNo, 1), MAX_FLOOR) - 1]; }
  function floorSeed(seed, floorNo) { return (seed + (floorNo - 1) * 1000003) >>> 0; }

  function newGame(baseSeed, opts) {
    opts = opts || {};
    var floorNo = opts.floor || 1;
    var seed = floorSeed(baseSeed, floorNo);
    var gen = { width: opts.width || 5 + floorNo, height: opts.height || 5 + (floorNo >> 1), loops: opts.loops };
    var floor = generateFloor(seed, gen);
    var items = placeItems(seed, floor);
    var doors = placeRiddleDoors(seed, floor, items, opts.riddles, opts.pools, opts.riddleDoors === undefined ? (floorNo >= 3 ? 3 : 2) : opts.riddleDoors);
    placeMimics(seed, floor, items, opts.mimics === undefined ? MIMICS[Math.min(floorNo, MAX_FLOOR) - 1] : opts.mimics);
    return {
      baseSeed: baseSeed,
      floorNo: floorNo,
      opts: opts,
      hasFragment: false,
      seed: seed,
      floor: floor,
      pos: floor.start,
      tokens: roomCost(seed, floor.start),
      turns: 0,
      history: [floor.start], // every room entered, oldest first
      windowSize: opts.windowSize || windowFor(floorNo),
      items: items,
      riddleDoors: doors,
      inventory: [],
      hasKey: false,
      memory: [null, null, null],
      summaries: [],
      compactUsed: false,
      coins: 0,
      hearts: HEARTS,
      dead: false,
      won: false,
      notes: [], // notes from the last session: what the three memory slots held when it ended
      forgottenBefore: 0, // rooms forgotten on earlier floors of this run
      mimicsBefore: 0 // mimics believed on earlier floors of this run
    };
  }

  // A fresh session after the run ends: floor 1 again, and ONLY the memory slots survive.
  // They come back as state.notes (shown at the start) and stay in the slots.
  function freshSession(baseSeed, prev, opts) {
    var g = newGame(baseSeed, opts);
    if (prev) {
      g.notes = prev.memory.slice();
      g.memory = prev.memory.slice();
    }
    return g;
  }

  // Daily seed: a stable number from a UTC date string 'YYYY-MM-DD'. The caller passes the
  // date in; this file never reads the clock.
  function dailySeed(dateStr) {
    var h = 2166136261;
    String('daily:' + dateStr).split('').forEach(function (ch) {
      h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    });
    return h % 1000000;
  }

  // Counts for the share line, summed over all floors of this run.
  function roomsForgotten(state) { return state.forgottenBefore + forgotten(state).length; }
  function mimicsBelieved(state) {
    return state.mimicsBefore + state.items.filter(function (it) { return it.kind === 'mimic' && it.taken; }).length;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function shareLine(state, day) {
    return 'context-window' + (day ? ' daily ' + day : '') + ': floor ' + state.floorNo + ', ' + plural(state.hearts, 'heart', 'hearts') + ' left, ' +
      plural(roomsForgotten(state), 'room', 'rooms') + ' forgotten, ' + plural(mimicsBelieved(state), 'mimic', 'mimics') + ' believed';
  }

  // Best floor record: pure helpers, storage itself lives in game.js.
  var BEST_KEY = 'context-window:best-floor';
  function bestFloor(stored, state) {
    var old = parseInt(stored, 10);
    if (!(old >= 0)) old = 0;
    return Math.max(old, state ? state.floorNo : 0);
  }

  // Lifetime record: runs, wins and the deepest floor. `stored` is the parsed localStorage value.
  var STATS_KEY = 'context-window:stats';
  function mergeRun(stored, state) {
    var o = { runs: 0, wins: 0, deepest: 0, rooms: 0 };
    if (stored && typeof stored === 'object') {
      Object.keys(o).forEach(function (k) { if (typeof stored[k] === 'number' && stored[k] >= 0 && stored[k] < 1e9) o[k] = Math.floor(stored[k]); });
    }
    o.runs += 1;
    if (state.won) o.wins += 1;
    o.deepest = Math.max(o.deepest, state.floorNo);
    o.rooms += roomsForgotten(state);
    return o;
  }
  function statsLine(s) {
    if (!s || !s.runs) return 'no sessions yet';
    return s.runs + (s.runs === 1 ? ' session' : ' sessions') + ', ' + s.wins + (s.wins === 1 ? ' win' : ' wins') + ', deepest floor ' + s.deepest + ', ' + s.rooms + ' rooms forgotten in all';
  }

  // Take the DEPLOY portal: a fresh floor. Memory slots, hearts, coins, tokens and turns
  // carry over; the key, fragment, notes, doors and summaries do not.
  function descend(state) {
    var lostBefore = roomsForgotten(state);
    var mimicsBefore = mimicsBelieved(state);
    var next = newGame(state.baseSeed, Object.assign({}, state.opts, { floor: state.floorNo + 1, windowSize: undefined }));
    next.tokens += state.tokens;
    next.turns = state.turns + 1;
    next.memory = state.memory;
    next.hearts = Math.min(HEARTS, state.hearts + HEAL_ON_DEPLOY);
    next.coins = state.coins;
    next.notes = state.notes;
    next.forgottenBefore = lostBefore;
    next.mimicsBefore = mimicsBefore;
    Object.keys(next).forEach(function (k) { state[k] = next[k]; });
    return state;
  }

  // Try to walk one step. Returns { moved, reason, cost }. Mutates state.
  function move(state, dir) {
    var d = DIRS[dir];
    var room = state.floor.rooms[state.pos];
    if (state.dead) return { moved: false, reason: 'dead', cost: 0 };
    if (!d || !room.doors[dir]) return { moved: false, reason: 'wall', cost: 0 };
    var id = (room.y + d.dy) * state.floor.width + (room.x + d.dx);
    var door = doorBetween(state, state.pos, id);
    if (door && !door.open) return { moved: false, reason: 'riddle', cost: 0, door: door };
    if (id === state.floor.exit && !state.hasKey) return { moved: false, reason: 'locked', cost: 0 };
    var cost = roomCost(state.seed, id);
    state.pos = id;
    state.tokens += cost;
    state.turns++;
    state.history.push(id);
    var got = pickUp(state);
    var res = { moved: true, id: id, cost: cost, got: got, doorsForgotten: forgetDoors(state) };
    if (id === state.floor.exit) {
      if (!state.hasFragment) res.portal = 'fragment'; // key is in hand, the task is not
      else if (state.floorNo >= MAX_FLOOR) { state.won = true; res.portal = 'won'; }
      else { descend(state); res.portal = 'down'; res.floorNo = state.floorNo; }
    }
    return res;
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

  function itemGlyph(state, id) {
    // A remembered room shows what you noted there (key beats the rest). A real key or
    // note shows in capitals: that cue exists only while its room is remembered (this is
    // only called for rooms in the window). A mimic that bit you shows as x.
    var best = '';
    state.inventory.forEach(function (e) {
      if (e.room === id && (!best || e.kind === 'key')) best = e.kind;
    });
    if (best === 'key' || best === 'note') return ITEM_GLYPH[best].toUpperCase();
    if (best) return ITEM_GLYPH[best];
    return state.items.some(function (it) { return it.kind === 'mimic' && it.taken && it.room === id; }) ? ITEM_GLYPH.mimic : '';
  }

  // What you can glimpse through an open door next to you: a key-like or note-like thing
  // (real or mimic, lower case, identical). Nothing else shows in rooms you have not entered.
  function glimpse(state, id) {
    var here = state.floor.rooms[state.pos];
    var adj = false;
    DIR_KEYS.forEach(function (k) {
      if (here.doors[k] && (here.y + DIRS[k].dy) * state.floor.width + here.x + DIRS[k].dx === id) adj = true;
    });
    if (!adj) return '';
    var g = '';
    state.items.forEach(function (it) {
      if (it.taken || it.room !== id) return;
      var look = it.kind === 'mimic' ? it.looks : it.kind;
      if (look === 'key' || look === 'note') g = ITEM_GLYPH[look];
    });
    return g;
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
        else if (inWindow[r.id]) ch = r.id === floor.exit ? '>' : itemGlyph(state, r.id) || roomType(state.seed, r.id).glyph;
        else if (been[r.id]) ch = '?';
        else ch = glimpse(state, r.id) || ' ';
        var known = inWindow[r.id];
        var east = known && r.doors.e ? '-' : ' ';
        var south = known && r.doors.s ? '|' : ' ';
        var dE = doorBetween(state, r.id, r.id + 1), dS = doorBetween(state, r.id, r.id + floor.width);
        if (r.doors.e && dE && !dE.open && known) east = '=';
        if (r.doors.s && dS && !dS.open && known) south = ':';
        row += ch + east;
        below += south + ' ';
      }
      lines.push(row);
      if (y < floor.height - 1) lines.push(below);
    }
    return lines.join('\n');
  }

  // A text version of the map for screen readers: where you are and what lies through each
  // door, using only what the drawn map shows (no peeking at forgotten rooms or unseen items).
  var DIR_NAMES = { n: 'north', e: 'east', s: 'south', w: 'west' };
  function describeView(state) {
    var floor = state.floor;
    var here = floor.rooms[state.pos];
    var inWindow = remembered(state);
    var been = {};
    state.history.forEach(function (id) { been[id] = true; });
    var parts = [];
    DIR_KEYS.forEach(function (k) {
      if (!here.doors[k]) return;
      var id = (here.y + DIRS[k].dy) * floor.width + here.x + DIRS[k].dx;
      var door = doorBetween(state, state.pos, id);
      var what;
      if (door && !door.open) what = 'a riddle door';
      else if (id === floor.exit && inWindow[id]) what = 'the DEPLOY portal';
      else if (inWindow[id]) what = 'a ' + roomType(state.seed, id).name;
      else if (been[id]) what = 'a room I have forgotten';
      else if (glimpse(state, id)) what = 'an unexplored room with something that looks like a ' + (glimpse(state, id) === ITEM_GLYPH.key ? 'key' : 'note');
      else what = 'an unexplored room';
      parts.push(DIR_NAMES[k] + ': ' + what);
    });
    return 'In a ' + roomType(state.seed, state.pos).name + ' on floor ' + state.floorNo + '. Exits: ' +
      (parts.length ? parts.join('; ') : 'none') + '. ' + Object.keys(inWindow).length + ' of ' + state.windowSize + ' rooms remembered.';
  }

  var api = { STATS_KEY: STATS_KEY, mergeRun: mergeRun, statsLine: statsLine, describeView: describeView, MIMICS: MIMICS, HEAL_ON_DEPLOY: HEAL_ON_DEPLOY, roomType: roomType, dailySeed: dailySeed, shareLine: shareLine, roomsForgotten: roomsForgotten, mimicsBelieved: mimicsBelieved, freshSession: freshSession, bestFloor: bestFloor, BEST_KEY: BEST_KEY, rng: rng, generateFloor: generateFloor, distances: distances, isConnected: isConnected, renderFloor: renderFloor,
    roomCost: roomCost, newGame: newGame, move: move, remembered: remembered, forgotten: forgotten, renderView: renderView,
    placeItems: placeItems, placeMimics: placeMimics, HEARTS: HEARTS, writeMemory: writeMemory, MEMORY_SLOTS: MEMORY_SLOTS, WRITE_COST: WRITE_COST, inventory: inventory, pickUp: pickUp, ITEM_GLYPH: ITEM_GLYPH,
    placeRiddleDoors: placeRiddleDoors, doorBetween: doorBetween, answerDoor: answerDoor, WRONG_COST: WRONG_COST,
    pick: pick, descend: descend, windowFor: windowFor, WINDOWS: WINDOWS, MAX_FLOOR: MAX_FLOOR, forgetDoors: forgetDoors, compact: compact, summarize: summarize, COMPACT_COST: COMPACT_COST, COMPACT_ROOMS: COMPACT_ROOMS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CW = api;
})(typeof window !== 'undefined' ? window : this);
