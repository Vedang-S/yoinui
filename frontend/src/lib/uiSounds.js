export const UI_SOUND_KINDS = [
  'tap',
  'page-turn',
  'stitch-open',
  'stitch-complete',
  'unstitch',
];

function isAudioAvailable() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || window.webkitAudioContext)
  );
}

/**
 * Creates a lightweight, zero-asset Web Audio tactile sound engine for cozy
 * handmade cloth taps, page turns, and distinct thread-stitching cues.
 */
export function createUiSoundEngine() {
  let ctx = null;
  let noiseBuffer = null;
  let enabled = true;
  let lastPageTurnAt = 0;

  const ensureContext = () => {
    if (!enabled || !isAudioAvailable()) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const getNoiseBuffer = (audioCtx) => {
    if (noiseBuffer) return noiseBuffer;
    const len = Math.floor(audioCtx.sampleRate * 0.25);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  };

  const scheduleNoiseBrush = (
    audioCtx,
    { delaySec = 0, durationSec = 0.08, freqStart = 600, freqEnd = 900, q = 1.2, peak = 0.06 },
  ) => {
    const startAt = audioCtx.currentTime + delaySec;
    const stopAt = startAt + durationSec + 0.02;

    const src = audioCtx.createBufferSource();
    src.buffer = getNoiseBuffer(audioCtx);

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, startAt);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, freqEnd),
      startAt + durationSec,
    );
    filter.Q.setValueAtTime(q, startAt);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.018, durationSec * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown disconnect errors
      }
    };

    src.start(startAt);
    src.stop(stopAt);
  };

  const scheduleTone = (
    audioCtx,
    {
      delaySec = 0,
      freqStart,
      freqEnd,
      waveform = 'sine',
      cutoffHz = 1200,
      attackSec = 0.015,
      decaySec = 0.16,
      peak = 0.07,
    },
  ) => {
    const startAt = audioCtx.currentTime + delaySec;
    const stopAt = startAt + attackSec + decaySec + 0.04;

    const osc = audioCtx.createOscillator();
    osc.type = waveform;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + decaySec);
    }

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startAt);
    filter.Q.setValueAtTime(0.65, startAt);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + attackSec + decaySec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore teardown disconnect errors
      }
    };

    osc.start(startAt);
    osc.stop(stopAt);
  };

  /** Soft muted wooden/thimble tap for general UI buttons and switches. */
  const playTap = () => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      const pitchJitter = 0.97 + Math.random() * 0.06;
      scheduleNoiseBrush(audioCtx, {
        durationSec: 0.022,
        freqStart: 920 * pitchJitter,
        freqEnd: 520,
        q: 1.5,
        peak: 0.032,
      });
      scheduleTone(audioCtx, {
        freqStart: 260 * pitchJitter,
        freqEnd: 145,
        cutoffHz: 620,
        attackSec: 0.006,
        decaySec: 0.058,
        peak: 0.055,
      });
      return true;
    } catch {
      return false;
    }
  };

  /** Quiet single cloth-brush sweep when gliding between calendar months. */
  const playPageTurn = () => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    const nowMs = Date.now();
    if (nowMs - lastPageTurnAt < 180) return false;
    lastPageTurnAt = nowMs;

    try {
      const startAt = audioCtx.currentTime;
      const durationSec = 0.12;
      const src = audioCtx.createBufferSource();
      src.buffer = getNoiseBuffer(audioCtx);

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, startAt);
      filter.frequency.exponentialRampToValueAtTime(760, startAt + durationSec * 0.45);
      filter.frequency.exponentialRampToValueAtTime(400, startAt + durationSec);
      filter.Q.setValueAtTime(1.05, startAt);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(0.038, startAt + durationSec * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);

      src.onended = () => {
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // Ignore teardown disconnect errors
        }
      };

      src.start(startAt);
      src.stop(startAt + durationSec + 0.03);
      return true;
    } catch {
      return false;
    }
  };

  /** Distinct warm linen needle-pluck when tapping "Stitch it" or today's empty star. */
  const playStitchOpen = () => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      scheduleNoiseBrush(audioCtx, {
        durationSec: 0.075,
        freqStart: 780,
        freqEnd: 1420,
        q: 1.6,
        peak: 0.044,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.025,
        freqStart: 392.0, // G4
        cutoffHz: 1150,
        attackSec: 0.014,
        decaySec: 0.42,
        peak: 0.068,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.055,
        freqStart: 587.33, // D5 faint shimmer
        cutoffHz: 1100,
        attackSec: 0.02,
        decaySec: 0.36,
        peak: 0.028,
      });
      return true;
    } catch {
      return false;
    }
  };

  /** Signature rising felt-harp fifth + double thread pull when stitching/saving a star. */
  const playStitchComplete = () => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      scheduleNoiseBrush(audioCtx, {
        delaySec: 0,
        durationSec: 0.085,
        freqStart: 680,
        freqEnd: 1380,
        q: 1.5,
        peak: 0.046,
      });
      scheduleNoiseBrush(audioCtx, {
        delaySec: 0.13,
        durationSec: 0.09,
        freqStart: 820,
        freqEnd: 1620,
        q: 1.7,
        peak: 0.042,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.04,
        freqStart: 523.25, // C5
        cutoffHz: 1400,
        attackSec: 0.032,
        decaySec: 0.92,
        peak: 0.064,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.15,
        freqStart: 783.99, // G5
        cutoffHz: 1420,
        attackSec: 0.045,
        decaySec: 1.08,
        peak: 0.056,
      });
      return true;
    } catch {
      return false;
    }
  };

  /** Soft reverse thread pull + descending wood-pluck when unstitching today's star. */
  const playUnstitch = () => {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    try {
      scheduleNoiseBrush(audioCtx, {
        durationSec: 0.11,
        freqStart: 1300,
        freqEnd: 680,
        q: 1.5,
        peak: 0.042,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.03,
        freqStart: 329.63, // E4
        cutoffHz: 900,
        attackSec: 0.015,
        decaySec: 0.28,
        peak: 0.052,
      });
      scheduleTone(audioCtx, {
        delaySec: 0.12,
        freqStart: 261.63, // C4
        cutoffHz: 820,
        attackSec: 0.018,
        decaySec: 0.36,
        peak: 0.048,
      });
      return true;
    } catch {
      return false;
    }
  };

  const setEnabled = (nextEnabled) => {
    enabled = Boolean(nextEnabled);
  };

  const isEnabled = () => enabled;

  const dispose = () => {
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      noiseBuffer = null;
    }
  };

  return {
    playTap,
    playPageTurn,
    playStitchOpen,
    playStitchComplete,
    playUnstitch,
    setEnabled,
    isEnabled,
    dispose,
  };
}

export const uiSounds = createUiSoundEngine();
