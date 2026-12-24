export const DEFAULT_NIGHT_HUSH_VOLUME = 0.55;
export const DEFAULT_AMBIENCE_ID = 'night-hush';
export const CHIME_VOICES = ['felt', 'bell', 'wood'];

export const AMBIENCE_PRESETS = [
  {
    id: 'night-hush',
    label: 'Midnight music box',
    description: 'Warm breathing chords and gentle felt chimes, no static.',
  },
  {
    id: 'rain-canvas',
    label: 'Rain on canvas',
    description: 'Crisp rainfall, cloth patter, water drops, and soft distant thunder.',
  },
  {
    id: 'hearth-crackle',
    label: 'Crackling hearth',
    description: 'Flickering fireplace glow with lively wood crackles and pops.',
  },
  {
    id: 'summer-meadow',
    label: 'Evening meadow',
    description: 'Airy dusk breeze with a stereo chorus of summer night crickets.',
  },
];

const AMBIENCE_ACOUSTIC_PROFILES = {
  'night-hush': {
    id: 'night-hush',
    bedType: 'velvet-chord-progression',
    frequencyBand: 'pure-tonal-warm',
    hasChimes: true,
    hasRainPatter: false,
    hasCrackle: false,
    hasCrickets: false,
  },
  'rain-canvas': {
    id: 'rain-canvas',
    bedType: 'bright-rain-wash',
    frequencyBand: 'mid-high-air',
    hasChimes: false,
    hasRainPatter: true,
    hasCrackle: false,
    hasCrickets: false,
  },
  'hearth-crackle': {
    id: 'hearth-crackle',
    bedType: 'flickering-ember-roar',
    frequencyBand: 'deep-low-plus-snaps',
    hasChimes: false,
    hasRainPatter: false,
    hasCrackle: true,
    hasCrickets: false,
  },
  'summer-meadow': {
    id: 'summer-meadow',
    bedType: 'airy-grass-breeze',
    frequencyBand: 'open-mid-plus-high-trill',
    hasChimes: false,
    hasRainPatter: false,
    hasCrackle: false,
    hasCrickets: true,
  },
};

const VALID_AMBIENCE_IDS = new Set(AMBIENCE_PRESETS.map((item) => item.id));

// Cozy 4-chord lullaby loop for Midnight music box (no noise hiss at all)
const LULLABY_CHORDS_HZ = [
  [130.81, 196.0, 246.94, 293.66], // Cmaj9
  [110.0, 164.81, 220.0, 246.94], // Am9
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
];

// Warm G3–E5 pentatonic span for music box / felt / wood chimes
const CHIME_NOTES_HZ = [
  196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25,
];
const MASTER_MAX_GAIN = 0.46;
const TARGET_NOISE_RMS = 0.26;

/**
 * Validates an ambience preset ID, falling back safely to DEFAULT_AMBIENCE_ID.
 *
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function normalizeAmbienceId(value) {
  if (typeof value === 'string' && VALID_AMBIENCE_IDS.has(value)) {
    return value;
  }
  return DEFAULT_AMBIENCE_ID;
}

/**
 * Returns the acoustic signature metadata for a preset ID, falling back to
 * `DEFAULT_AMBIENCE_ID` for unknown values.
 *
 * @param {string | null | undefined} presetId
 */
export function getAmbienceAcousticProfile(presetId) {
  const id = normalizeAmbienceId(presetId);
  return AMBIENCE_ACOUSTIC_PROFILES[id];
}

function pickVoiceConfig(voice, rand) {
  if (voice === 'bell') {
    return {
      waveform: 'triangle',
      cutoffHz: Math.round(1150 + rand() * 420),
      attackSec: Number((0.03 + rand() * 0.04).toFixed(2)),
      decaySec: Number((3.6 + rand() * 1.4).toFixed(2)),
      gain: Number((0.068 + rand() * 0.016).toFixed(3)),
      overtoneRatio: 2.005,
      overtoneGain: 0.022,
      overtoneDecaySec: 2.3,
    };
  }

  if (voice === 'wood') {
    return {
      waveform: 'sine',
      cutoffHz: Math.round(880 + rand() * 320),
      attackSec: Number((0.012 + rand() * 0.016).toFixed(3)),
      decaySec: Number((2.0 + rand() * 0.9).toFixed(2)),
      gain: Number((0.08 + rand() * 0.016).toFixed(3)),
      overtoneRatio: 3.0,
      overtoneGain: 0.022,
      overtoneDecaySec: 0.72,
    };
  }

  // Default 'felt': soft velvety sine with gentle octave whisper
  return {
    waveform: 'sine',
    cutoffHz: Math.round(920 + rand() * 260),
    attackSec: Number((0.18 + rand() * 0.1).toFixed(2)),
    decaySec: Number((3.4 + rand() * 1.3).toFixed(2)),
    gain: Number((0.072 + rand() * 0.015).toFixed(3)),
    overtoneRatio: 2.0,
    overtoneGain: 0.018,
    overtoneDecaySec: 2.4,
  };
}

/**
 * Picks a cozy varied chime event (voice, non-repeating pitch, subtle detune,
 * stereo placement, and occasional delayed companion echo note).
 *
 * @param {number} [lastNoteIdx]
 * @param {() => number} [rand]
 */
export function pickChimeEvent(lastNoteIdx = -1, rand = Math.random) {
  let noteIdx = Math.floor(rand() * CHIME_NOTES_HZ.length) % CHIME_NOTES_HZ.length;
  if (noteIdx === lastNoteIdx && CHIME_NOTES_HZ.length > 1) {
    noteIdx = (noteIdx + 1 + Math.floor(rand() * (CHIME_NOTES_HZ.length - 1))) % CHIME_NOTES_HZ.length;
  }

  const voiceIdx = Math.floor(rand() * CHIME_VOICES.length) % CHIME_VOICES.length;
  const voice = CHIME_VOICES[voiceIdx];
  const baseCfg = pickVoiceConfig(voice, rand);

  const pan = Number(((rand() * 2 - 1) * 0.55).toFixed(2));
  const detuneCents = Number(((rand() * 2 - 1) * 5).toFixed(1));

  const notes = [
    {
      freq: CHIME_NOTES_HZ[noteIdx],
      detuneCents,
      delaySec: 0,
      pan,
      ...baseCfg,
    },
  ];

  if (rand() < 0.25) {
    const step = rand() < 0.5 ? -1 : 1;
    let echoIdx = noteIdx + step;
    if (echoIdx < 0) echoIdx = noteIdx + 2;
    if (echoIdx >= CHIME_NOTES_HZ.length) echoIdx = noteIdx - 2;

    const echoPan = Number(Math.max(-0.55, Math.min(0.55, -pan * 0.7)).toFixed(2));
    notes.push({
      freq: CHIME_NOTES_HZ[echoIdx],
      detuneCents: Number(((rand() * 2 - 1) * 5).toFixed(1)),
      delaySec: Number((0.65 + rand() * 0.7).toFixed(2)),
      pan: echoPan,
      ...baseCfg,
      gain: Number((baseCfg.gain * 0.65).toFixed(3)),
      overtoneGain: Number((baseCfg.overtoneGain * 0.55).toFixed(3)),
      decaySec: Number((baseCfg.decaySec * 0.92).toFixed(2)),
    });
  }

  return { noteIdx, voice, notes };
}

/**
 * Clamps volume safely to [0.1, 1], falling back to DEFAULT_NIGHT_HUSH_VOLUME.
 *
 * @param {number} value
 * @returns {number}
 */
export function clampNightHushVolume(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_NIGHT_HUSH_VOLUME;
  }
  return Math.max(0.1, Math.min(1, Number(value.toFixed(2))));
}

/**
 * Checks whether Web Audio synthesis is available in the current runtime.
 *
 * @returns {boolean}
 */
export function isWebAudioAvailable() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || window.webkitAudioContext)
  );
}

function normalizeBufferRms(samples, targetRms = TARGET_NOISE_RMS) {
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
  const scale = rms > 1e-6 ? targetRms / rms : 1;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] * scale;
    samples[i] = v > 0.95 ? 0.95 : v < -0.95 ? -0.95 : v;
  }
}

function crossfadeAndNormalize(ctx, rawBuilder, durationSec = 6, crossfadeSec = 0.35) {
  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const fadeSamples = Math.min(Math.floor(sampleRate * crossfadeSec), Math.floor(totalSamples / 4));
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const output = buffer.getChannelData(ch);
    const raw = rawBuilder(totalSamples + fadeSamples);

    for (let i = 0; i < totalSamples; i += 1) {
      if (i < fadeSamples) {
        const t = i / fadeSamples;
        output[i] = raw[totalSamples + i] * (1 - t) + raw[i] * t;
      } else {
        output[i] = raw[i];
      }
    }

    normalizeBufferRms(output, TARGET_NOISE_RMS);
  }

  return buffer;
}

function createCrossfadedBrownNoiseBuffer(ctx, durationSec = 6, crossfadeSec = 0.35) {
  return crossfadeAndNormalize(
    ctx,
    (len) => {
      const raw = new Float32Array(len);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.024 * white) / 1.024;
        raw[i] = last;
      }
      return raw;
    },
    durationSec,
    crossfadeSec,
  );
}

function createCrossfadedPinkNoiseBuffer(ctx, durationSec = 6, crossfadeSec = 0.35) {
  return crossfadeAndNormalize(
    ctx,
    (len) => {
      const raw = new Float32Array(len);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
      }
      return raw;
    },
    durationSec,
    crossfadeSec,
  );
}

function createCrossfadedWhiteNoiseBuffer(ctx, durationSec = 6, crossfadeSec = 0.35) {
  return crossfadeAndNormalize(
    ctx,
    (len) => {
      const raw = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        raw[i] = Math.random() * 2 - 1;
      }
      return raw;
    },
    durationSec,
    crossfadeSec,
  );
}

function createCrackleImpulseBuffer(ctx, durationSec = 0.014) {
  const len = Math.max(96, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / len;
    const attack = t < 0.04 ? t / 0.04 : 1;
    const decay = Math.exp(-t * 11.5);
    data[i] = (Math.random() * 2 - 1) * attack * decay;
  }
  return buffer;
}

function createRainTapBuffer(ctx, durationSec = 0.016) {
  const len = Math.max(96, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / len;
    const env = Math.sin(Math.min(1, t / 0.12) * (Math.PI / 2)) * Math.exp(-t * 7.8);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  return buffer;
}

function createSapSizzleBuffer(ctx, durationSec = 0.045) {
  const len = Math.max(128, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / len;
    const env = Math.sin(Math.PI * t);
    data[i] = (Math.random() * 2 - 1) * env * 0.85;
  }
  return buffer;
}

function createCozyReverbImpulse(ctx, durationSec = 1.9, decay = 2.6) {
  const length = Math.max(256, Math.floor(ctx.sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Gentle warm damping so the reverb tail feels like cloth and wood, not tin
      lp = lp * 0.72 + white * 0.28;
      const env = Math.pow(1 - i / length, decay);
      data[i] = lp * env;
    }
  }
  return impulse;
}

function safeDisconnect(node) {
  if (!node) return;
  try {
    node.disconnect();
  } catch {
    // Ignore disconnect errors during teardown
  }
}

function connectWithOptionalPan(ctx, sourceNode, destGain, panValue) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(panValue, ctx.currentTime);
    sourceNode.connect(panner);
    panner.connect(destGain);
    return panner;
  }
  sourceNode.connect(destGain);
  return null;
}

/**
 * Creates an offline Web Audio controller synthesizing 4 drastically distinct,
 * cozy stereo-reverb ambient soundscapes (`night-hush`, `rain-canvas`,
 * `hearth-crackle`, `summer-meadow`).
 */
export function createNightHushController() {
  let ctx = null;
  let masterGain = null;
  let limiter = null;
  let reverbInput = null;
  let reverbNode = null;
  let reverbOut = null;
  let isEnabled = false;
  let isPausedForRecording = false;
  let wasRunningBeforeRecord = false;
  let volume = DEFAULT_NIGHT_HUSH_VOLUME;
  let ambience = DEFAULT_AMBIENCE_ID;
  let suspendTimer = null;
  let activeScene = null;
  const teardownTimers = new Set();
  let visibilityAttached = false;
  let lastChimeNoteIdx = -1;
  let chordIdx = 0;

  let cachedBrownBuffer = null;
  let cachedPinkBuffer = null;
  let cachedWhiteBuffer = null;
  let cachedCrackleBuffer = null;
  let cachedRainTapBuffer = null;
  let cachedSizzleBuffer = null;

  const targetMasterGain = () => Math.max(0.0001, volume * MASTER_MAX_GAIN);

  const scheduleOnScene = (scene, fn, delayMs) => {
    if (!scene || scene.disposed) return;
    const tid = setTimeout(() => {
      scene.timers.delete(tid);
      if (scene.disposed || scene !== activeScene) return;
      if (!isEnabled || isPausedForRecording) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!ctx || ctx.state !== 'running') return;
      fn();
    }, delayMs);
    scene.timers.add(tid);
  };

  const clearSceneTimers = (scene) => {
    if (!scene) return;
    scene.disposed = true;
    for (const tid of scene.timers) {
      clearTimeout(tid);
    }
    scene.timers.clear();
  };

  const clearAllTimers = () => {
    if (suspendTimer !== null) {
      clearTimeout(suspendTimer);
      suspendTimer = null;
    }
    if (activeScene) {
      clearSceneTimers(activeScene);
    }
    for (const tid of teardownTimers) {
      clearTimeout(tid);
    }
    teardownTimers.clear();
  };

  const teardownScene = (scene, fadeSec = 0.25) => {
    if (!scene) return;
    clearSceneTimers(scene);
    if (!ctx) {
      scene.sources = [];
      scene.nodes = [];
      return;
    }
    try {
      const now = ctx.currentTime;
      scene.gain.gain.cancelScheduledValues(now);
      scene.gain.gain.setValueAtTime(Math.max(0.0001, scene.gain.gain.value), now);
      scene.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      scene.reverbSend.gain.cancelScheduledValues(now);
      scene.reverbSend.gain.setValueAtTime(Math.max(0.0001, scene.reverbSend.gain.value), now);
      scene.reverbSend.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // Ignore scheduling errors
    }

    const tid = setTimeout(() => {
      teardownTimers.delete(tid);
      for (const src of scene.sources) {
        try {
          src.stop();
        } catch {
          // Ignore already stopped source
        }
        safeDisconnect(src);
      }
      for (const node of scene.nodes) {
        safeDisconnect(node);
      }
      safeDisconnect(scene.gain);
      safeDisconnect(scene.reverbSend);
    }, Math.round(fadeSec * 1000) + 60);
    teardownTimers.add(tid);
  };

  const connectWet = (sourceNode, scene, sendLevel) => {
    if (!reverbInput || sendLevel <= 0) return null;
    const send = ctx.createGain();
    send.gain.setValueAtTime(sendLevel, ctx.currentTime);
    sourceNode.connect(send);
    send.connect(scene.reverbSend);
    return send;
  };

  // --- Soundscape 1: Midnight music box (pure tonal lullaby, ZERO static hiss) ---

  const fireLullabyChord = (scene) => {
    try {
      const chord = LULLABY_CHORDS_HZ[chordIdx % LULLABY_CHORDS_HZ.length];
      chordIdx += 1;
      const now = ctx.currentTime;
      const holdSec = 8.4;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      filter.Q.setValueAtTime(0.6, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.085, now + 2.6);
      env.gain.setValueAtTime(0.085, now + holdSec - 2.0);
      env.gain.exponentialRampToValueAtTime(0.0001, now + holdSec + 2.0);

      filter.connect(env);
      env.connect(scene.gain);
      const wet = connectWet(env, scene, 0.55);

      const oscs = chord.map((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((idx - 1.5) * 3.5, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.52 : 0.24, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        osc.stop(now + holdSec + 2.2);
        return { osc, g };
      });

      oscs[0].osc.onended = () => {
        for (const item of oscs) {
          safeDisconnect(item.osc);
          safeDisconnect(item.g);
        }
        safeDisconnect(filter);
        safeDisconnect(env);
        safeDisconnect(wet);
      };
    } catch {
      // Ignore scheduling errors
    }
  };

  const scheduleChimeNote = (note, scene) => {
    const startAt = ctx.currentTime + note.delaySec;
    const stopAt = startAt + note.attackSec + note.decaySec + 0.2;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(note.cutoffHz, startAt);
    filter.Q.setValueAtTime(0.65, startAt);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(note.gain, startAt + note.attackSec);
    env.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + note.attackSec + note.decaySec,
    );

    filter.connect(env);
    const panner = connectWithOptionalPan(ctx, env, scene.gain, note.pan);
    const wet = connectWet(env, scene, 0.52);

    const primary = ctx.createOscillator();
    primary.type = note.waveform;
    primary.frequency.setValueAtTime(note.freq, startAt);
    primary.detune.setValueAtTime(note.detuneCents, startAt);
    primary.connect(filter);

    let overtone = null;
    let overtoneGainNode = null;
    if (note.overtoneRatio && note.overtoneGain > 0) {
      overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(note.freq * note.overtoneRatio, startAt);
      overtone.detune.setValueAtTime(note.detuneCents * 0.5, startAt);

      overtoneGainNode = ctx.createGain();
      overtoneGainNode.gain.setValueAtTime(0.0001, startAt);
      overtoneGainNode.gain.linearRampToValueAtTime(
        note.overtoneGain,
        startAt + Math.min(0.05, note.attackSec + 0.01),
      );
      overtoneGainNode.gain.exponentialRampToValueAtTime(
        0.0001,
        startAt + Math.max(0.25, note.overtoneDecaySec),
      );

      overtone.connect(overtoneGainNode);
      overtoneGainNode.connect(filter);
      overtone.start(startAt);
      overtone.stop(Math.min(stopAt, startAt + note.overtoneDecaySec + 0.15));
    }

    primary.onended = () => {
      safeDisconnect(primary);
      safeDisconnect(overtone);
      safeDisconnect(overtoneGainNode);
      safeDisconnect(filter);
      safeDisconnect(env);
      safeDisconnect(panner);
      safeDisconnect(wet);
    };

    primary.start(startAt);
    primary.stop(stopAt);
  };

  const fireNightChime = (scene, gainScale = 1.45) => {
    try {
      const event = pickChimeEvent(lastChimeNoteIdx);
      lastChimeNoteIdx = event.noteIdx;
      for (const note of event.notes) {
        scheduleChimeNote(
          {
            ...note,
            gain: Math.min(0.24, note.gain * gainScale),
            overtoneGain: Math.min(0.08, note.overtoneGain * gainScale),
          },
          scene,
        );
      }
    } catch {
      // Never break UI if chime scheduling fails
    }
  };

  // --- Soundscape 2: Rain on canvas (rainfall + cloth patter + drops + distant thunder) ---

  const fireRainTap = (scene) => {
    try {
      const now = ctx.currentTime;
      if (!cachedRainTapBuffer) {
        cachedRainTapBuffer = createRainTapBuffer(ctx, 0.016);
      }
      const src = ctx.createBufferSource();
      src.buffer = cachedRainTapBuffer;
      src.playbackRate.setValueAtTime(0.82 + Math.random() * 0.72, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 + Math.random() * 2200, now);
      filter.Q.setValueAtTime(1.4 + Math.random() * 1.1, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.08 + Math.random() * 0.06, now);

      src.connect(filter);
      filter.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, (Math.random() * 2 - 1) * 0.88);

      src.onended = () => {
        safeDisconnect(src);
        safeDisconnect(filter);
        safeDisconnect(env);
        safeDisconnect(panner);
      };
      src.start(now);
    } catch {
      // Ignore scheduling errors
    }
  };

  // Authentic Minnaert water-droplet plink chirps UPWARD in pitch
  const fireWaterDrop = (scene) => {
    try {
      const now = ctx.currentTime;
      const f0 = 560 + Math.random() * 540;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.75, now + 0.038);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.04, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      osc.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, (Math.random() * 2 - 1) * 0.78);
      const wet = connectWet(env, scene, 0.42);

      osc.onended = () => {
        safeDisconnect(osc);
        safeDisconnect(env);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Ignore scheduling errors
    }
  };

  const fireDistantThunder = (scene) => {
    try {
      if (!cachedBrownBuffer) {
        cachedBrownBuffer = createCrossfadedBrownNoiseBuffer(ctx, 6, 0.35);
      }
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = cachedBrownBuffer;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(55, now);
      lp.frequency.linearRampToValueAtTime(125, now + 1.1);
      lp.frequency.exponentialRampToValueAtTime(52, now + 4.4);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.85);
      env.gain.exponentialRampToValueAtTime(0.08, now + 2.1);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 4.5);

      src.connect(lp);
      lp.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, (Math.random() * 2 - 1) * 0.35);
      const wet = connectWet(env, scene, 0.35);

      src.onended = () => {
        safeDisconnect(src);
        safeDisconnect(lp);
        safeDisconnect(env);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      src.start(now);
      src.stop(now + 4.7);
    } catch {
      // Ignore scheduling errors
    }
  };

  // --- Soundscape 3: Crackling hearth (flickering flame roar + crisp snaps + wood pops) ---

  const fireCrackleSnap = (scene, startOffsetSec = 0) => {
    try {
      const startAt = ctx.currentTime + startOffsetSec;
      if (!cachedCrackleBuffer) {
        cachedCrackleBuffer = createCrackleImpulseBuffer(ctx, 0.014);
      }
      const src = ctx.createBufferSource();
      src.buffer = cachedCrackleBuffer;
      src.playbackRate.setValueAtTime(0.75 + Math.random() * 1.15, startAt);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200 + Math.random() * 3600, startAt);
      filter.Q.setValueAtTime(1.8, startAt);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.22 + Math.random() * 0.16, startAt);

      src.connect(filter);
      filter.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, (Math.random() * 2 - 1) * 0.72);
      const wet = connectWet(env, scene, 0.16);

      src.onended = () => {
        safeDisconnect(src);
        safeDisconnect(filter);
        safeDisconnect(env);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      src.start(startAt);
    } catch {
      // Ignore scheduling errors
    }
  };

  const fireWoodLogPop = (scene) => {
    try {
      const now = ctx.currentTime;
      const fStart = 460 + Math.random() * 360;
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(fStart, now);
      thump.frequency.exponentialRampToValueAtTime(130, now + 0.026);

      const thumpEnv = ctx.createGain();
      thumpEnv.gain.setValueAtTime(0.0001, now);
      thumpEnv.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.1, now + 0.003);
      thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      thump.connect(thumpEnv);
      const panVal = (Math.random() * 2 - 1) * 0.5;
      const panner = connectWithOptionalPan(ctx, thumpEnv, scene.gain, panVal);
      const wet = connectWet(thumpEnv, scene, 0.18);

      thump.onended = () => {
        safeDisconnect(thump);
        safeDisconnect(thumpEnv);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      thump.start(now);
      thump.stop(now + 0.06);

      if (!cachedCrackleBuffer) {
        cachedCrackleBuffer = createCrackleImpulseBuffer(ctx, 0.014);
      }
      const burst = ctx.createBufferSource();
      burst.buffer = cachedCrackleBuffer;
      burst.playbackRate.setValueAtTime(0.6 + Math.random() * 0.35, now);

      const burstFilter = ctx.createBiquadFilter();
      burstFilter.type = 'bandpass';
      burstFilter.frequency.setValueAtTime(950 + Math.random() * 350, now);
      burstFilter.Q.setValueAtTime(1.6, now);

      const burstEnv = ctx.createGain();
      burstEnv.gain.setValueAtTime(0.2 + Math.random() * 0.08, now);

      burst.connect(burstFilter);
      burstFilter.connect(burstEnv);
      const burstPanner = connectWithOptionalPan(ctx, burstEnv, scene.gain, panVal);

      burst.onended = () => {
        safeDisconnect(burst);
        safeDisconnect(burstFilter);
        safeDisconnect(burstEnv);
        safeDisconnect(burstPanner);
      };
      burst.start(now);

      // Occasional short sap-sizzle hiss after a warm log pop
      if (Math.random() < 0.45) {
        if (!cachedSizzleBuffer) {
          cachedSizzleBuffer = createSapSizzleBuffer(ctx, 0.045);
        }
        const sizzle = ctx.createBufferSource();
        sizzle.buffer = cachedSizzleBuffer;
        const sf = ctx.createBiquadFilter();
        sf.type = 'bandpass';
        sf.frequency.setValueAtTime(3800, now + 0.02);
        sf.Q.setValueAtTime(2.0, now + 0.02);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.09, now + 0.02);
        sizzle.connect(sf);
        sf.connect(sg);
        const sp = connectWithOptionalPan(ctx, sg, scene.gain, panVal);
        sizzle.onended = () => {
          safeDisconnect(sizzle);
          safeDisconnect(sf);
          safeDisconnect(sg);
          safeDisconnect(sp);
        };
        sizzle.start(now + 0.02);
      }
    } catch {
      // Ignore scheduling errors
    }
  };

  // --- Soundscape 4: Evening meadow (airy breeze + 3-cricket stereo chorus + owl) ---

  const fireCricketPhrase = (scene, baseFreqHz, panVal, gainScale = 1) => {
    try {
      const now = ctx.currentTime;
      const chirps = 3; // gentle 3-pulse evening chirp
      const chirpDur = 0.016;
      const chirpGap = 0.036;
      const peakGain = (0.075 + Math.random() * 0.03) * gainScale;
      const freq = baseFreqHz + (Math.random() * 2 - 1) * 70;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(5800, now);
      lowpass.Q.setValueAtTime(0.7, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      for (let i = 0; i < chirps; i += 1) {
        const t = now + i * chirpGap;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peakGain, t + 0.003);
        env.gain.setValueAtTime(peakGain, t + chirpDur * 0.55);
        env.gain.exponentialRampToValueAtTime(0.0001, t + chirpDur);
      }

      lowpass.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, panVal);
      const wet = connectWet(env, scene, 0.28);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);
      osc1.connect(lowpass);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, now);
      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.18, now);
      osc2.connect(harmGain);
      harmGain.connect(lowpass);

      const stopAt = now + chirps * chirpGap + 0.06;
      osc1.onended = () => {
        safeDisconnect(osc1);
        safeDisconnect(osc2);
        safeDisconnect(harmGain);
        safeDisconnect(lowpass);
        safeDisconnect(env);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      osc1.start(now);
      osc2.start(now);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
    } catch {
      // Ignore scheduling errors
    }
  };

  const fireMeadowOwlCall = (scene) => {
    try {
      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.05, now + 0.09);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      env.gain.setValueAtTime(0.0001, now + 0.54);
      env.gain.linearRampToValueAtTime(0.044, now + 0.64);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.setValueAtTime(278, now + 0.54);

      osc.connect(filter);
      filter.connect(env);
      const panner = connectWithOptionalPan(ctx, env, scene.gain, (Math.random() * 2 - 1) * 0.6);
      const wet = connectWet(env, scene, 0.48);

      osc.onended = () => {
        safeDisconnect(osc);
        safeDisconnect(filter);
        safeDisconnect(env);
        safeDisconnect(panner);
        safeDisconnect(wet);
      };
      osc.start(now);
      osc.stop(now + 1.15);
    } catch {
      // Ignore scheduling errors
    }
  };

  // --- Scene scheduling & routing ---

  const startSceneLoops = (scene) => {
    if (scene.presetId === 'night-hush') {
      const loopChords = () => {
        fireLullabyChord(scene);
        scheduleOnScene(scene, loopChords, 8500);
      };
      const loopChimes = () => {
        fireNightChime(scene, 1.45);
        scheduleOnScene(scene, loopChimes, 7000 + Math.round(Math.random() * 6500));
      };
      scheduleOnScene(scene, loopChords, 80);
      scheduleOnScene(scene, loopChimes, 900);
    } else if (scene.presetId === 'rain-canvas') {
      const loopPatter = () => {
        fireRainTap(scene);
        scheduleOnScene(scene, loopPatter, 180 + Math.round(Math.random() * 280));
      };
      const loopDrops = () => {
        fireWaterDrop(scene);
        scheduleOnScene(scene, loopDrops, 2400 + Math.round(Math.random() * 3100));
      };
      const loopThunder = () => {
        fireDistantThunder(scene);
        scheduleOnScene(scene, loopThunder, 26000 + Math.round(Math.random() * 16000));
      };
      scheduleOnScene(scene, loopPatter, 120);
      scheduleOnScene(scene, loopDrops, 900);
      scheduleOnScene(scene, loopThunder, 14000);
    } else if (scene.presetId === 'hearth-crackle') {
      const loopCrackles = () => {
        const count = 1 + (Math.random() < 0.35 ? 1 : 0);
        for (let i = 0; i < count; i += 1) {
          fireCrackleSnap(scene, i * (0.025 + Math.random() * 0.045));
        }
        scheduleOnScene(scene, loopCrackles, 450 + Math.round(Math.random() * 900));
      };
      const loopPops = () => {
        fireWoodLogPop(scene);
        scheduleOnScene(scene, loopPops, 3200 + Math.round(Math.random() * 4300));
      };
      scheduleOnScene(scene, loopCrackles, 320);
      scheduleOnScene(scene, loopPops, 1800);
    } else if (scene.presetId === 'summer-meadow') {
      const loopCricketLeft = () => {
        fireCricketPhrase(scene, 3980, -0.62, 1.0);
        scheduleOnScene(scene, loopCricketLeft, 3400 + Math.round(Math.random() * 2800));
      };
      const loopCricketRight = () => {
        fireCricketPhrase(scene, 4320, 0.64, 0.88);
        scheduleOnScene(scene, loopCricketRight, 4500 + Math.round(Math.random() * 3500));
      };
      const loopOwl = () => {
        fireMeadowOwlCall(scene);
        scheduleOnScene(scene, loopOwl, 15000 + Math.round(Math.random() * 11000));
      };
      scheduleOnScene(scene, loopCricketLeft, 600);
      scheduleOnScene(scene, loopCricketRight, 2200);
      scheduleOnScene(scene, loopOwl, 6500);
    }
  };

  const ensureContext = () => {
    if (ctx) return true;
    if (!isWebAudioAvailable()) return false;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    if (typeof ctx.createDynamicsCompressor === 'function') {
      limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-12, ctx.currentTime);
      limiter.knee.setValueAtTime(18, ctx.currentTime);
      limiter.ratio.setValueAtTime(4, ctx.currentTime);
      limiter.attack.setValueAtTime(0.006, ctx.currentTime);
      limiter.release.setValueAtTime(0.18, ctx.currentTime);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    if (typeof ctx.createConvolver === 'function') {
      reverbInput = ctx.createGain();
      reverbInput.gain.setValueAtTime(1, ctx.currentTime);
      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createCozyReverbImpulse(ctx, 1.9, 2.6);
      reverbOut = ctx.createGain();
      reverbOut.gain.setValueAtTime(0.75, ctx.currentTime);

      reverbInput.connect(reverbNode);
      reverbNode.connect(reverbOut);
      reverbOut.connect(masterGain);
    }

    return true;
  };

  const buildScene = (presetId, fadeSec = 0.35) => {
    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    sceneGain.connect(masterGain);

    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.0001, ctx.currentTime);
    if (reverbInput) {
      reverbSend.connect(reverbInput);
    }

    const sources = [];
    const nodes = [];
    const trackSrc = (s) => {
      sources.push(s);
      return s;
    };
    const trackNode = (n) => {
      nodes.push(n);
      return n;
    };

    const getBrown = () => {
      if (!cachedBrownBuffer) cachedBrownBuffer = createCrossfadedBrownNoiseBuffer(ctx, 6, 0.35);
      return cachedBrownBuffer;
    };
    const getPink = () => {
      if (!cachedPinkBuffer) cachedPinkBuffer = createCrossfadedPinkNoiseBuffer(ctx, 6, 0.35);
      return cachedPinkBuffer;
    };
    const getWhite = () => {
      if (!cachedWhiteBuffer) cachedWhiteBuffer = createCrossfadedWhiteNoiseBuffer(ctx, 6, 0.35);
      return cachedWhiteBuffer;
    };

    if (presetId === 'rain-canvas') {
      // Gentle high-passed rainfall wash (clean 24dB/oct 1400 Hz high-pass, no harshness)
      const rainSrc = trackSrc(ctx.createBufferSource());
      rainSrc.buffer = getWhite();
      rainSrc.loop = true;

      const rainHp1 = trackNode(ctx.createBiquadFilter());
      rainHp1.type = 'highpass';
      rainHp1.frequency.setValueAtTime(1400, ctx.currentTime);
      rainHp1.Q.setValueAtTime(0.65, ctx.currentTime);

      const rainHp2 = trackNode(ctx.createBiquadFilter());
      rainHp2.type = 'highpass';
      rainHp2.frequency.setValueAtTime(1400, ctx.currentTime);
      rainHp2.Q.setValueAtTime(0.65, ctx.currentTime);

      const rainLp = trackNode(ctx.createBiquadFilter());
      rainLp.type = 'lowpass';
      rainLp.frequency.setValueAtTime(4400, ctx.currentTime);

      const gustLfo = trackSrc(ctx.createOscillator());
      gustLfo.type = 'sine';
      gustLfo.frequency.setValueAtTime(0.06, ctx.currentTime);
      const gustDepth = trackNode(ctx.createGain());
      gustDepth.gain.setValueAtTime(360, ctx.currentTime);
      gustLfo.connect(gustDepth);
      gustDepth.connect(rainLp.frequency);

      const rainGain = trackNode(ctx.createGain());
      rainGain.gain.setValueAtTime(0.22, ctx.currentTime);

      rainSrc.connect(rainHp1);
      rainHp1.connect(rainHp2);
      rainHp2.connect(rainLp);
      rainLp.connect(rainGain);
      rainGain.connect(sceneGain);

      // Very light high-passed air layer
      const airSrc = trackSrc(ctx.createBufferSource());
      airSrc.buffer = getPink();
      airSrc.loop = true;
      const airHp = trackNode(ctx.createBiquadFilter());
      airHp.type = 'highpass';
      airHp.frequency.setValueAtTime(1100, ctx.currentTime);
      const airLp = trackNode(ctx.createBiquadFilter());
      airLp.type = 'lowpass';
      airLp.frequency.setValueAtTime(3200, ctx.currentTime);
      const airGain = trackNode(ctx.createGain());
      airGain.gain.setValueAtTime(0.07, ctx.currentTime);

      airSrc.connect(airHp);
      airHp.connect(airLp);
      airLp.connect(airGain);
      airGain.connect(sceneGain);

      rainSrc.start();
      gustLfo.start();
      airSrc.start();
    } else if (presetId === 'hearth-crackle') {
      // Soft flickering fireplace roar (zero high static hiss)
      const flameSrc = trackSrc(ctx.createBufferSource());
      flameSrc.buffer = getBrown();
      flameSrc.loop = true;

      const flameHp = trackNode(ctx.createBiquadFilter());
      flameHp.type = 'highpass';
      flameHp.frequency.setValueAtTime(35, ctx.currentTime);

      const flameLp = trackNode(ctx.createBiquadFilter());
      flameLp.type = 'lowpass';
      flameLp.frequency.setValueAtTime(110, ctx.currentTime);

      const flameGain = trackNode(ctx.createGain());
      flameGain.gain.setValueAtTime(0.42, ctx.currentTime);

      const lfo1 = trackSrc(ctx.createOscillator());
      lfo1.type = 'sine';
      lfo1.frequency.setValueAtTime(0.18, ctx.currentTime);
      const lfo1Cutoff = trackNode(ctx.createGain());
      lfo1Cutoff.gain.setValueAtTime(28, ctx.currentTime);
      lfo1.connect(lfo1Cutoff);
      lfo1Cutoff.connect(flameLp.frequency);

      const lfo2 = trackSrc(ctx.createOscillator());
      lfo2.type = 'sine';
      lfo2.frequency.setValueAtTime(0.48, ctx.currentTime);
      const lfo2Gain = trackNode(ctx.createGain());
      lfo2Gain.gain.setValueAtTime(0.09, ctx.currentTime);
      lfo2.connect(lfo2Gain);
      lfo2Gain.connect(flameGain.gain);

      flameSrc.connect(flameHp);
      flameHp.connect(flameLp);
      flameLp.connect(flameGain);
      flameGain.connect(sceneGain);

      flameSrc.start();
      lfo1.start();
      lfo2.start();
    } else if (presetId === 'summer-meadow') {
      // Light airy dusk grass breeze so the 3-cricket chorus shines
      const windSrc = trackSrc(ctx.createBufferSource());
      windSrc.buffer = getPink();
      windSrc.loop = true;

      const windHp = trackNode(ctx.createBiquadFilter());
      windHp.type = 'highpass';
      windHp.frequency.setValueAtTime(500, ctx.currentTime);

      const windBand = trackNode(ctx.createBiquadFilter());
      windBand.type = 'bandpass';
      windBand.frequency.setValueAtTime(1100, ctx.currentTime);
      windBand.Q.setValueAtTime(0.85, ctx.currentTime);

      const windLfo = trackSrc(ctx.createOscillator());
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.1, ctx.currentTime);
      const windLfoDepth = trackNode(ctx.createGain());
      windLfoDepth.gain.setValueAtTime(260, ctx.currentTime);
      windLfo.connect(windLfoDepth);
      windLfoDepth.connect(windBand.frequency);

      const windGain = trackNode(ctx.createGain());
      windGain.gain.setValueAtTime(0.12, ctx.currentTime);

      windSrc.connect(windHp);
      windHp.connect(windBand);
      windBand.connect(windGain);
      windGain.connect(sceneGain);

      windSrc.start();
      windLfo.start();
    }
    // 'night-hush' intentionally has NO continuous noise hiss — pure breathing chords & chimes

    const now = ctx.currentTime;
    sceneGain.gain.linearRampToValueAtTime(1, now + fadeSec);
    reverbSend.gain.linearRampToValueAtTime(1, now + fadeSec);
    return {
      presetId,
      gain: sceneGain,
      reverbSend,
      sources,
      nodes,
      timers: new Set(),
      disposed: false,
    };
  };

  const activateScene = (fadeSec = 0.35) => {
    if (!ctx || !masterGain) return;
    if (activeScene && activeScene.presetId === ambience && !activeScene.disposed) {
      return;
    }
    const prev = activeScene;
    const next = buildScene(ambience, fadeSec);
    activeScene = next;
    if (prev) {
      teardownScene(prev, 0.25);
    }
    startSceneLoops(next);
  };

  const fadeOutAndSuspend = (fadeSec = 0.5) => {
    if (activeScene) {
      clearSceneTimers(activeScene);
    }
    if (!ctx || !masterGain) return;

    if (suspendTimer !== null) {
      clearTimeout(suspendTimer);
      suspendTimer = null;
    }

    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // Ignore Web Audio scheduling errors
    }

    suspendTimer = setTimeout(() => {
      suspendTimer = null;
      if ((!isEnabled || isPausedForRecording || document.visibilityState === 'hidden') && ctx) {
        ctx.suspend().catch(() => {});
      }
    }, Math.round(fadeSec * 1000) + 80);
  };

  const fadeInFromResume = (fadeSec = 0.55) => {
    if (!ctx || !masterGain) return;
    if (suspendTimer !== null) {
      clearTimeout(suspendTimer);
      suspendTimer = null;
    }

    const resumePromise = ctx.state === 'suspended' ? ctx.resume() : Promise.resolve();
    resumePromise
      .then(() => {
        if (!isEnabled || isPausedForRecording) return;
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(targetMasterGain(), now + fadeSec);

        if (activeScene && activeScene.presetId === ambience && !activeScene.disposed) {
          return;
        }
        if (activeScene && activeScene.presetId === ambience && activeScene.disposed) {
          activeScene.disposed = false;
          startSceneLoops(activeScene);
          return;
        }
        activateScene(0.32);
      })
      .catch(() => {
        // Autoplay policy blocked resume; fail quietly without breaking UI
      });
  };

  const handleVisibilityChange = () => {
    if (typeof document === 'undefined' || !isEnabled || isPausedForRecording) return;
    if (document.visibilityState === 'hidden') {
      fadeOutAndSuspend(0.38);
    } else {
      fadeInFromResume(0.6);
    }
  };

  const attachVisibilityListener = () => {
    if (visibilityAttached || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityAttached = true;
  };

  const start = (nextVolume, nextAmbienceId) => {
    if (typeof nextVolume === 'number') {
      volume = clampNightHushVolume(nextVolume);
    }
    if (typeof nextAmbienceId === 'string') {
      ambience = normalizeAmbienceId(nextAmbienceId);
    }
    isEnabled = true;
    isPausedForRecording = false;

    if (!isWebAudioAvailable()) return false;
    attachVisibilityListener();

    if (!ensureContext()) return false;
    fadeInFromResume(0.5);
    return true;
  };

  const setAmbience = (nextAmbienceId) => {
    const normalized = normalizeAmbienceId(nextAmbienceId);
    ambience = normalized;
    if (!isEnabled || isPausedForRecording) return;
    if (!isWebAudioAvailable()) return;
    attachVisibilityListener();
    if (!ensureContext()) return;
    fadeInFromResume(0.35);
  };

  const stop = () => {
    isEnabled = false;
    wasRunningBeforeRecord = false;
    fadeOutAndSuspend(0.45);
  };

  const setVolume = (nextVolume) => {
    volume = clampNightHushVolume(nextVolume);
    if (!ctx || !masterGain || !isEnabled || isPausedForRecording) return;
    try {
      masterGain.gain.setTargetAtTime(targetMasterGain(), ctx.currentTime, 0.14);
    } catch {
      // Ignore scheduling errors
    }
  };

  const pauseForRecording = () => {
    if (isPausedForRecording) return;
    wasRunningBeforeRecord = isEnabled;
    isPausedForRecording = true;
    if (wasRunningBeforeRecord) {
      fadeOutAndSuspend(0.25);
    }
  };

  const resumeAfterRecording = () => {
    if (!isPausedForRecording) return;
    isPausedForRecording = false;
    const shouldResume = wasRunningBeforeRecord && isEnabled;
    wasRunningBeforeRecord = false;
    if (shouldResume) {
      fadeInFromResume(0.6);
    }
  };

  const dispose = () => {
    clearAllTimers();
    isEnabled = false;
    isPausedForRecording = false;
    wasRunningBeforeRecord = false;
    activeScene = null;
    cachedBrownBuffer = null;
    cachedPinkBuffer = null;
    cachedWhiteBuffer = null;
    cachedCrackleBuffer = null;
    cachedRainTapBuffer = null;
    cachedSizzleBuffer = null;
    if (visibilityAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityAttached = false;
    }
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      masterGain = null;
      limiter = null;
      reverbInput = null;
      reverbNode = null;
      reverbOut = null;
    }
  };

  const getState = () => ({
    enabled: isEnabled,
    volume,
    ambience,
    pausedForRecording: isPausedForRecording,
    available: isWebAudioAvailable(),
  });

  return {
    start,
    stop,
    setVolume,
    setAmbience,
    pauseForRecording,
    resumeAfterRecording,
    dispose,
    getState,
  };
}

export const nightHushController = createNightHushController();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    nightHushController.dispose();
  });
}
