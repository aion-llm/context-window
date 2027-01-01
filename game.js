// Rendering and input. Pure rules live in logic.js.
(function () {
  var screen = document.getElementById('screen');
  var log = document.getElementById('log');
  var seed = Math.floor(Math.random() * 1e6);
  var floor = CW.generateFloor(seed);
  screen.textContent = 'FLOOR 1 (seed ' + seed + ') - full map, for now\n\n' + CW.renderFloor(floor);
  log.textContent = 'I have read the task and fully understood it. I remember every room. (Forgetting is not implemented yet.)';
})();
