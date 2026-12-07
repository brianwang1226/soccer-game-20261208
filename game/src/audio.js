// Synthesised sound, no audio files: a kick thump, a referee whistle and a crowd
// cheer, all built with the Web Audio API. Everything is best-effort — a browser
// that refuses audio just plays silent.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  /** Resume the context on a user gesture (browsers block audio before one). */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gainValue, filterFreq) {
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    const t0 = c.currentTime;
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock,
    /** A boot hitting the ball: low thump, harder when the kick is harder. */
    kick(power) {
      tone(140, 0.12, 'sine', 0.25 + 0.45 * power, 55);
      noise(0.06, 0.12 * power, 900);
    },
    /** The referee's whistle: two short blasts for a goal, one long one for full time. */
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        window.setTimeout(() => tone(2350, 0.35, 'square', 0.08), i * 420);
      }
    },
    /** The crowd roaring after a goal: filtered noise swelling, then fading. */
    cheer() {
      noise(1.6, 0.5, 700);
      noise(1.1, 0.3, 1400);
    },
    /** A short groan when a shot is saved or goes wide. */
    groan() {
      noise(0.7, 0.22, 350);
    },
  };
}
