// All sound is synthesised with WebAudio: an engine hum that follows speed, a skid
// hiss, checkpoint beeps and a finish fanfare. No audio files, no network.
import { AUDIO } from './config.js';

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let noise = null;
  let noiseGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(band);
      band.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && ctx.state === 'suspended') void ctx.resume();
  }

  function engineSound(speed, throttle, racing) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, speed / 560));
    const freq = AUDIO.engineBase + ratio * (AUDIO.engineTop - AUDIO.engineBase) + (throttle ? 14 : 0);
    engine.frequency.setTargetAtTime(freq, t, 0.06);
    engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.06 : 0, t, 0.1);
  }

  function skidSound(active) {
    if (!ctx || muted) return;
    noiseGain.gain.setTargetAtTime(active ? 0.05 : 0, ctx.currentTime, 0.08);
  }

  function beep(freq, dur, when = 0, type = 'square', vol = 0.12) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function checkpoint() {
    beep(880, 0.12);
  }
  function lap() {
    beep(660, 0.1);
    beep(990, 0.16, 0.1);
  }
  function countdownBeep(final) {
    beep(final ? 1320 : 440, final ? 0.35 : 0.14);
  }
  function finish() {
    [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, i * 0.13, 'triangle', 0.16));
  }
  function toggleMute() {
    muted = !muted;
    if (ctx) {
      engineGain.gain.value = 0;
      noiseGain.gain.value = 0;
    }
    return muted;
  }

  return { ensure, resume, engineSound, skidSound, checkpoint, lap, countdownBeep, finish, toggleMute, get muted() { return muted; }, get started() { return started; } };
}
