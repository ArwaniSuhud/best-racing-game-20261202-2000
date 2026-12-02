// All sound in Senja Circuit is synthesised live with WebAudio — no audio
// files, no network. Engine hum follows speed, tyres hiss on grass and in
// hard corners, and short blips mark the countdown, checkpoints and laps.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineFilter: null,
    skidGain: null,
    muted: false,
    // Build the graph on the first user gesture; headless browsers may have
    // no audio device at all, so every step is guarded and silent on failure.
    ensure() {
      if (audio.ctx) {
        if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
        return;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);

        const engineOsc = ctx.createOscillator();
        engineOsc.type = 'sawtooth';
        const engineOsc2 = ctx.createOscillator();
        engineOsc2.type = 'square';
        const engineFilter = ctx.createBiquadFilter();
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 900;
        const engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        engineOsc.connect(engineFilter);
        engineOsc2.connect(engineFilter);
        engineFilter.connect(engineGain);
        engineGain.connect(master);
        engineOsc.start();
        engineOsc2.start();

        // Looping white noise for tyre skid, kept silent until needed.
        const noiseLen = ctx.sampleRate;
        const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;
        const skidFilter = ctx.createBiquadFilter();
        skidFilter.type = 'bandpass';
        skidFilter.frequency.value = 750;
        const skidGain = ctx.createGain();
        skidGain.gain.value = 0;
        noise.connect(skidFilter);
        skidFilter.connect(skidGain);
        skidGain.connect(master);
        noise.start();

        audio.ctx = ctx;
        audio.master = master;
        audio.engineOsc = engineOsc;
        audio.engineOsc2 = engineOsc2;
        audio.engineGain = engineGain;
        audio.engineFilter = engineFilter;
        audio.skidGain = skidGain;
      } catch {
        audio.ctx = null;
      }
    },
    // Called every frame while racing: engine pitch from speed, skid from slide.
    update(speed, maxSpeed, skid, racing) {
      if (!audio.ctx || audio.muted) {
        if (audio.engineGain) audio.engineGain.gain.value = 0;
        if (audio.skidGain) audio.skidGain.gain.value = 0;
        return;
      }
      const ratio = Math.min(Math.abs(speed) / maxSpeed, 1);
      const t = audio.ctx.currentTime;
      const freq = 55 + ratio * 165 + (skid > 0.5 ? 12 : 0);
      audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      audio.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.06);
      audio.engineFilter.frequency.setTargetAtTime(500 + ratio * 1600, t, 0.1);
      audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.075 : 0, t, 0.09);
      audio.skidGain.gain.setTargetAtTime(racing ? skid * 0.11 : 0, t, 0.05);
    },
    // One short blip: countdown ticks, checkpoint and lap chimes, finish fanfare.
    beep(freq = 660, seconds = 0.12, type = 'sine', volume = 0.22) {
      if (!audio.ctx || audio.muted) return;
      try {
        const t = audio.ctx.currentTime;
        const osc = audio.ctx.createOscillator();
        const gain = audio.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(volume, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
        osc.connect(gain);
        gain.connect(audio.master);
        osc.start(t);
        osc.stop(t + seconds + 0.02);
      } catch {
        // A blip is never worth crashing the game over.
      }
    },
    countTick(final) {
      audio.beep(final ? 990 : 520, final ? 0.35 : 0.12, 'square', 0.2);
    },
    lapChime() {
      audio.beep(740, 0.1, 'sine', 0.2);
      setTimeout(() => audio.beep(1108, 0.16, 'sine', 0.2), 110);
    },
    finishFanfare() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => audio.beep(f, 0.22, 'triangle', 0.22), i * 130);
      });
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
      return audio.muted;
    },
  };
  return audio;
}
