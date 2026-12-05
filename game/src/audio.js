// Synthesised sound effects, WebAudio only, no audio files: a scan ping, a cutting
// buzz, a pickup chime, a dock clunk, a collision thud, an upgrade arpeggio and a
// win fanfare. The context is created on the first user gesture; shot mode never
// gestures, so every call guards for a missing context and stays silent.
export function createAudio() {
  let ctx = null;
  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }
  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }
  function noise(dur, gain, lowpass) {
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = c.createGain();
      g.gain.value = gain;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
    } catch { /* see above */ }
  }
  return {
    unlock() { ensure(); },
    scan() { tone(880, 0.35, 'sine', 0.08, 1760); },
    lock() { tone(1320, 0.08, 'square', 0.05); tone(1760, 0.12, 'square', 0.05); },
    cut() { tone(90, 0.18, 'sawtooth', 0.05, 70); },
    pickup() { tone(660, 0.1, 'triangle', 0.09); setTimeout(() => tone(990, 0.16, 'triangle', 0.09), 90); },
    dock() { noise(0.12, 0.12, 400); tone(140, 0.2, 'sine', 0.12, 70); },
    hit() { noise(0.15, 0.16, 300); tone(90, 0.2, 'sine', 0.14, 45); },
    upgrade() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.09), i * 80)); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 120)); },
  };
}
