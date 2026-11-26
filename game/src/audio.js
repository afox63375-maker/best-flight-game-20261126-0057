// Synthesised sound: no audio files, just WebAudio oscillators and
// filtered noise. The engine hums with the throttle, the wind rises with
// speed, a chime marks each ring and a thud marks the ground.
export function makeSoundEngine() {
  const engine = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineSub: null,
    engineGain: null,
    windSource: null,
    windGain: null,
    started: false,
  };

  function ensureContext() {
    if (engine.ctx) return engine.ctx;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const ctx = new AudioContext();
    engine.ctx = ctx;
    engine.master = ctx.createGain();
    engine.master.gain.value = 0.5;
    engine.master.connect(ctx.destination);
    // Engine: a sawtooth plus a sub sine, through a low-pass filter.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engine.engineGain = ctx.createGain();
    engine.engineGain.gain.value = 0;
    engine.engineOsc = ctx.createOscillator();
    engine.engineOsc.type = 'sawtooth';
    engine.engineOsc.frequency.value = 62;
    engine.engineSub = ctx.createOscillator();
    engine.engineSub.type = 'sine';
    engine.engineSub.frequency.value = 31;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.7;
    engine.engineOsc.connect(filter);
    engine.engineSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(engine.engineGain);
    engine.engineGain.connect(engine.master);
    engine.engineOsc.start();
    engine.engineSub.start();
    // Wind: a looped noise buffer through a band-pass filter.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    engine.windGain = ctx.createGain();
    engine.windGain.gain.value = 0;
    engine.windSource = ctx.createBufferSource();
    engine.windSource.buffer = buffer;
    engine.windSource.loop = true;
    engine.windSource.connect(windFilter);
    windFilter.connect(engine.windGain);
    engine.windGain.connect(engine.master);
    engine.windSource.start();
    return ctx;
  }

  // Start audio on the first user gesture (browsers block it before that).
  engine.start = function start() {
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    engine.started = true;
  };

  // Called every frame: pitch the engine with throttle, wind with speed.
  engine.update = function update(throttle, speed, airborne) {
    if (!engine.ctx || !engine.started) return;
    const t = engine.ctx.currentTime;
    const rpm = 52 + throttle * 58;
    engine.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    engine.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    const loud = airborne ? 0.05 + throttle * 0.09 : 0.02 + throttle * 0.05;
    engine.engineGain.gain.setTargetAtTime(loud, t, 0.1);
    const wind = airborne ? Math.min(0.16, (speed / 96) * 0.16) : 0;
    engine.windGain.gain.setTargetAtTime(wind, t, 0.15);
  };

  function tone(freq, startAt, duration, type, volume) {
    if (!engine.ctx || !engine.started) return;
    const osc = engine.ctx.createOscillator();
    const gain = engine.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(volume, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    osc.connect(gain);
    gain.connect(engine.master);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.05);
  }

  engine.ringChime = function ringChime() {
    if (!engine.ctx || !engine.started) return;
    const now = engine.ctx.currentTime;
    tone(880, now, 0.5, 'sine', 0.22);
    tone(1318, now + 0.09, 0.55, 'sine', 0.18);
    tone(1760, now + 0.18, 0.6, 'sine', 0.12);
  };

  engine.thud = function thud(hard) {
    if (!engine.ctx || !engine.started) return;
    const now = engine.ctx.currentTime;
    tone(hard ? 70 : 120, now, 0.35, 'sine', hard ? 0.5 : 0.3);
  };

  engine.fanfare = function fanfare() {
    if (!engine.ctx || !engine.started) return;
    const now = engine.ctx.currentTime;
    [523, 659, 784, 1046].forEach((freq, i) => tone(freq, now + i * 0.12, 0.5, 'triangle', 0.2));
  };

  return engine;
}
