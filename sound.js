/* Tiny synthesized sounds for context-window. No audio files. tones() is pure so the tests can
   check it; the mute choice is kept in localStorage. Works in browsers (CWSound) and Node. */
(function (root) {
  'use strict';
  var KEY = 'context-window:muted';

  // Each event: a list of [frequency Hz, length s, start offset s, wave].
  var EVENTS = {
    step: [[196, 0.03, 0, 'triangle']],
    item: [[660, 0.07, 0, 'square'], [990, 0.09, 0.07, 'square']],
    mimic: [[160, 0.18, 0, 'sawtooth'], [110, 0.3, 0.16, 'sawtooth']],
    door: [[330, 0.07, 0, 'square'], [440, 0.07, 0.07, 'square'], [660, 0.1, 0.14, 'square']],
    wrong: [[200, 0.12, 0, 'square'], [170, 0.16, 0.12, 'square']],
    forget: [[440, 0.08, 0, 'sine'], [330, 0.12, 0.08, 'sine']],
    deploy: [[392, 0.1, 0, 'square'], [523, 0.1, 0.1, 'square'], [784, 0.2, 0.2, 'square']],
    over: [[294, 0.2, 0, 'sawtooth'], [220, 0.2, 0.2, 'sawtooth'], [147, 0.5, 0.4, 'sawtooth']]
  };

  function tones(event) { return EVENTS[event] ? EVENTS[event].map(function (t) { return t.slice(); }) : []; }
  function names() { return Object.keys(EVENTS); }

  var ctx = null, muted = false;
  if (root.document) { try { muted = root.localStorage.getItem(KEY) === '1'; } catch (e) { muted = false; } }

  function play(event) {
    if (muted || !root.document) return;
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      tones(event).forEach(function (t) {
        var t0 = ctx.currentTime + t[2], o = ctx.createOscillator(), g = ctx.createGain();
        o.type = t[3]; o.frequency.value = t[0];
        g.gain.setValueAtTime(0.05, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t[1]);
        o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + t[1]);
      });
    } catch (e) { /* no audio: fine */ }
  }
  function isMuted() { return muted; }
  function toggle() {
    muted = !muted;
    try { root.localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (!muted) play('item');
    return muted;
  }

  var api = { KEY: KEY, tones: tones, names: names, play: play, isMuted: isMuted, toggle: toggle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CWSound = api;
})(typeof window !== 'undefined' ? window : globalThis);
