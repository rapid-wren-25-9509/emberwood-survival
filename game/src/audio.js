// WebAudio synth sounds only — no audio assets, no network. Everything is an
// oscillator or filtered noise burst, created lazily on the first user gesture.

/** Create the sound board. `enabled` flips off after a context error so a bad browser never breaks the game. */
export function createAudio() {
  let context = null;
  let master = null;
  let crackleTimer = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) { enabled = false; return null; }
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      enabled = false;
      return null;
    }
    return context;
  }

  /** A short oscillator blip with a pitch slide. */
  function tone(freqStart, freqEnd, seconds, type, volume) {
    const ctx = ensureContext();
    if (!ctx || !master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch { /* sound is decoration; never let it break the game */ }
  }

  /** A burst of filtered noise, for chops, thuds and fire crackle. */
  function noise(seconds, filterFreq, volume, type = 'lowpass') {
    const ctx = ensureContext();
    if (!ctx || !master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(now);
    } catch { /* decoration only */ }
  }

  return {
    /** Call on the first key or click so the context is allowed to start. */
    unlock() { ensureContext(); },
    chop() { noise(0.09, 900, 0.5); tone(180, 90, 0.08, 'triangle', 0.25); },
    mine() { tone(1400, 500, 0.07, 'square', 0.12); noise(0.06, 2400, 0.3, 'highpass'); },
    pickup() { tone(660, 990, 0.12, 'sine', 0.3); },
    eat() { tone(420, 640, 0.14, 'sine', 0.28); },
    build() { tone(220, 330, 0.16, 'triangle', 0.3); noise(0.1, 700, 0.25); },
    swing() { noise(0.12, 1800, 0.22, 'bandpass'); },
    hit() { tone(240, 120, 0.12, 'sawtooth', 0.3); noise(0.08, 1200, 0.3); },
    hurt() { tone(320, 140, 0.22, 'sawtooth', 0.32); },
    wolfDie() { tone(300, 60, 0.5, 'sawtooth', 0.3); },
    growl() { tone(90, 55, 0.7, 'sawtooth', 0.22); },
    mission() { tone(523, 523, 0.1, 'sine', 0.28); setTimeout(() => tone(784, 784, 0.16, 'sine', 0.28), 110); },
    night() { tone(196, 98, 0.8, 'triangle', 0.3); tone(147, 98, 0.9, 'sine', 0.2); },
    dawn() { tone(262, 392, 0.4, 'sine', 0.25); setTimeout(() => tone(392, 523, 0.4, 'sine', 0.25), 180); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.3, 'sine', 0.3), i * 160)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, f * 0.9, 0.35, 'triangle', 0.28), i * 180)); },
    /** A soft looping crackle while a campfire burns; call again to refresh, stop() to end. */
    crackle() {
      const ctx = ensureContext();
      if (!ctx) return;
      if (crackleTimer !== null) return;
      crackleTimer = window.setInterval(() => {
        if (Math.random() < 0.6) noise(0.05 + Math.random() * 0.06, 1400 + Math.random() * 1200, 0.05 + Math.random() * 0.06, 'bandpass');
      }, 140);
    },
    stopCrackle() {
      if (crackleTimer !== null) { window.clearInterval(crackleTimer); crackleTimer = null; }
    },
  };
}
