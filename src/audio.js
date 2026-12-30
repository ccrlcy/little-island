const SOUND_STORAGE_KEY = "little_island_ambient_sound";

function createNoiseBuffer(ctx, type = "pink", seconds = 4) {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (type === "pink") {
    // Paul Kellet's refined pink noise approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
  } else {
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.35;
    }
  }
  return buffer;
}

export function createAmbientAudio() {
  let ctx = null;
  let masterGain = null;
  let graphBuilt = false;

  // Autoplay-safe default: OFF unless explicitly saved as "on"
  let savedPref = false;
  try {
    savedPref = window.localStorage.getItem(SOUND_STORAGE_KEY) === "on";
  } catch {
    savedPref = false;
  }
  let enabled = false;

  function buildGraph() {
    if (graphBuilt) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // 1. Gentle ocean waves (looping pink noise -> lowpass -> LFO-modulated gain)
    const waveSrc = ctx.createBufferSource();
    waveSrc.buffer = createNoiseBuffer(ctx, "pink", 5);
    waveSrc.loop = true;

    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = "lowpass";
    waveFilter.frequency.value = 420;
    waveFilter.Q.value = 0.7;

    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.24;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = "sine";
    waveLfo.frequency.value = 0.14; // ~7s wave roll cycle
    const waveLfoDepth = ctx.createGain();
    waveLfoDepth.gain.value = 0.16;
    waveLfo.connect(waveLfoDepth);
    waveLfoDepth.connect(waveGain.gain);

    waveSrc.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(masterGain);

    // 2. Soft coastal breeze (looping white noise -> sweeping bandpass -> quiet gain)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = createNoiseBuffer(ctx, "white", 4);
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 620;
    windFilter.Q.value = 1.6;

    const windFreqLfo = ctx.createOscillator();
    windFreqLfo.type = "sine";
    windFreqLfo.frequency.value = 0.08;
    const windFreqDepth = ctx.createGain();
    windFreqDepth.gain.value = 240;
    windFreqLfo.connect(windFreqDepth);
    windFreqDepth.connect(windFilter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.value = 0.055;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);

    waveSrc.start();
    waveLfo.start();
    windSrc.start();
    windFreqLfo.start();
    graphBuilt = true;
  }

  function persist(state) {
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, state ? "on" : "off");
    } catch {
      // Ignore storage errors
    }
  }

  function setEnabled(nextState) {
    enabled = Boolean(nextState);
    persist(enabled);

    if (enabled) {
      buildGraph();
      if (!ctx || !masterGain) return false;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.85, now, 0.35);
    } else if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  // Optional: resume user's saved preference after an explicit user gesture
  function applySavedPreferenceOnGesture() {
    if (savedPref && !enabled) {
      setEnabled(true);
    }
    return enabled;
  }

  // Tiny cozy meow chirp when petting the island cat (only if ambient audio or context is unlocked)
  function playMeow() {
    if (!enabled || !ctx) return;
    try {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.32);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // Ignore audio errors
    }
  }

  return {
    isEnabled: () => enabled,
    hasSavedOn: () => savedPref,
    setEnabled,
    toggle,
    applySavedPreferenceOnGesture,
    playMeow
  };
}
