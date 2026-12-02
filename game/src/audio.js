// Sound, all of it synthesised: an engine hum whose pitch follows the
// player's speed, a beep for the countdown, a two-note chirp for a lap and
// a little fanfare at the finish. Nothing is loaded, nothing is recorded;
// the context only starts after the player's first gesture, as browsers
// require, and M toggles it off.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur, vol, type) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(vol, context.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + dur);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + dur + 0.02);
    } catch {
      // Sound is garnish: a failure here must never stop the race.
    }
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Called every frame with the player's speed: the hum follows it. */
    engine(speed, throttle) {
      if (!context || muted || !engineGain) return;
      const ratio = Math.min(1, Math.abs(speed) / 540);
      engine.frequency.value = 52 + ratio * 165 + (throttle > 0 ? 8 : 0);
      engineGain.gain.value = 0.028 + ratio * 0.05;
    },
    engineOff() {
      if (engineGain) engineGain.gain.value = 0;
    },
    count(final) {
      beep(final ? 880 : 440, 0, 0.16, 0.12);
    },
    go() {
      beep(880, 0, 0.1, 0.12);
      beep(1320, 0.09, 0.22, 0.12);
    },
    lap() {
      beep(660, 0, 0.1, 0.1);
      beep(990, 0.1, 0.16, 0.1);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.22, 0.11, 'triangle'));
    },
  };
}
