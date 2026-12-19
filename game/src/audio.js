/* Skyline Rings — procedural WebAudio: jet hum, wind, chimes. No audio files. */
(function () {
  'use strict';
  var ctx = null, engineOsc = null, engineOsc2 = null, engineGain = null,
      engineFilter = null, windGain = null, master = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);

    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'triangle'; engineOsc2.frequency.value = 110;
    var g2 = ctx.createGain(); g2.gain.value = 0.6;
    engineOsc.connect(engineFilter); engineOsc2.connect(g2); g2.connect(engineFilter);
    engineOsc.start(); engineOsc2.start();

    // wind: filtered noise loop
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0.0;
    noise.connect(bp); bp.connect(windGain); windGain.connect(master);
    noise.start();
  }

  function update(throttle, speedFrac, running) {
    if (!ctx) return;
    var t = ctx.currentTime;
    var f = 52 + throttle * 165 + speedFrac * 30;
    engineOsc.frequency.setTargetAtTime(f, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(f * 2.02, t, 0.08);
    engineFilter.frequency.setTargetAtTime(360 + throttle * 1500, t, 0.1);
    engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.13 : 0.0, t, 0.12);
    windGain.gain.setTargetAtTime(running ? speedFrac * speedFrac * 0.16 : 0.0, t, 0.15);
  }

  function tone(freq, dur, delay, type, vol) {
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function ringChime(n) {
    var base = 660 + n * 55;
    tone(base, 0.5, 0, 'sine', 0.26);
    tone(base * 1.5, 0.65, 0.09, 'sine', 0.22);
    tone(base * 2, 0.8, 0.18, 'triangle', 0.14);
  }
  function jingle() {
    [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.7, i * 0.14, 'triangle', 0.24); });
  }
  function thud() { tone(64, 0.5, 0, 'sine', 0.5); tone(42, 0.8, 0.05, 'sine', 0.45); }
  function warnBeep() { tone(1180, 0.14, 0, 'square', 0.07); }

  window.SkyAudio = { init: init, update: update, ringChime: ringChime, jingle: jingle, thud: thud, warnBeep: warnBeep };
})();
