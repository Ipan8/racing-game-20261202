// Sound, synthesised live with WebAudio — no sound files at all. The
// engine is a sawtooth whose pitch follows the car's speed; skids are
// filtered noise; the countdown beeps and the finish plays a short
// arpeggio. Everything is guarded: with no AudioContext (headless, or
// before the first gesture) the game stays silent and keeps working.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 900;
      engine.connect(lowpass);
      lowpass.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      // Skid: a looping noise buffer through a bandpass filter.
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skid = ctx.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skid.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function resume() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function beep(freq, dur, when) {
    if (!ensure() || muted) return;
    try {
      const t = ctx.currentTime + (when || 0);
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* stay silent */ }
  }

  function silenceGains() {
    if (engineGain) engineGain.gain.value = 0;
    if (skidGain) skidGain.gain.value = 0;
  }

  return {
    resume,
    toggleMute() {
      muted = !muted;
      silenceGains();
      return muted;
    },
    // Call every frame with the player's speed (px/s) and drift state.
    update(speed, drifting, running) {
      if (!ensure() || muted) return;
      try {
        if (ctx.state === 'suspended') return;
        const loud = running ? 0.045 + Math.min(0.05, Math.abs(speed) / 9000) : 0;
        engineGain.gain.setTargetAtTime(loud, ctx.currentTime, 0.08);
        const pitch = 55 + Math.abs(speed) * 0.32;
        engine.frequency.setTargetAtTime(pitch, ctx.currentTime, 0.06);
        skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, ctx.currentTime, 0.05);
      } catch { /* stay silent */ }
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.35 : 0.16, 0);
    },
    chime() {
      beep(660, 0.12, 0);
      beep(880, 0.18, 0.11);
    },
    fanfare() {
      beep(523, 0.14, 0);
      beep(659, 0.14, 0.13);
      beep(784, 0.14, 0.26);
      beep(1046, 0.3, 0.39);
    },
  };
}
