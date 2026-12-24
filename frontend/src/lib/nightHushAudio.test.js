import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENCE_PRESETS,
  CHIME_VOICES,
  clampNightHushVolume,
  createNightHushController,
  DEFAULT_AMBIENCE_ID,
  DEFAULT_NIGHT_HUSH_VOLUME,
  getAmbienceAcousticProfile,
  isWebAudioAvailable,
  normalizeAmbienceId,
  pickChimeEvent,
} from './nightHushAudio.js';

test('clampNightHushVolume bounds values cleanly to [0.1, 1] with safe fallback', () => {
  assert.equal(clampNightHushVolume(0.75), 0.75);
  assert.equal(clampNightHushVolume(0.02), 0.1);
  assert.equal(clampNightHushVolume(1.8), 1);
  assert.equal(clampNightHushVolume(NaN), DEFAULT_NIGHT_HUSH_VOLUME);
  assert.equal(clampNightHushVolume(null), DEFAULT_NIGHT_HUSH_VOLUME);
});

test('createNightHushController degrades safely without Web Audio and tracks recording pause state', () => {
  assert.equal(isWebAudioAvailable(), false);

  const controller = createNightHushController();
  assert.equal(controller.getState().enabled, false);
  assert.equal(controller.getState().available, false);

  assert.equal(controller.start(0.7), false);
  assert.equal(controller.getState().enabled, true);
  assert.equal(controller.getState().volume, 0.7);

  controller.setVolume(0.4);
  assert.equal(controller.getState().volume, 0.4);

  controller.pauseForRecording();
  assert.equal(controller.getState().pausedForRecording, true);

  controller.resumeAfterRecording();
  assert.equal(controller.getState().pausedForRecording, false);
  assert.equal(controller.getState().enabled, true);

  controller.stop();
  assert.equal(controller.getState().enabled, false);

  controller.dispose();
});

test('pickChimeEvent avoids repeating pitches, covers all voices, and builds occasional two-note echoes', () => {
  const seenVoices = new Set();
  let lastIdx = -1;
  let sawSingle = false;
  let sawEcho = false;

  let seed = 17;
  const pseudoRand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < 60; i += 1) {
    const event = pickChimeEvent(lastIdx, pseudoRand);
    assert.notEqual(event.noteIdx, lastIdx);
    assert.ok(CHIME_VOICES.includes(event.voice));
    seenVoices.add(event.voice);

    if (event.notes.length === 1) sawSingle = true;
    if (event.notes.length === 2) {
      sawEcho = true;
      assert.ok(event.notes[1].delaySec >= 0.65 && event.notes[1].delaySec <= 1.35);
      assert.ok(event.notes[1].gain < event.notes[0].gain);
    }

    for (const note of event.notes) {
      assert.ok(note.freq > 150 && note.freq < 800);
      assert.ok(note.pan >= -0.55 && note.pan <= 0.55);
      assert.ok(note.attackSec > 0 && note.decaySec > 0.5);
      assert.ok(note.gain > 0);
    }

    lastIdx = event.noteIdx;
  }

  assert.equal(seenVoices.size, CHIME_VOICES.length);
  assert.equal(sawSingle, true);
  assert.equal(sawEcho, true);
});

test('AMBIENCE_PRESETS exposes 4 distinct presets and controller tracks ambience selection safely', () => {
  assert.equal(AMBIENCE_PRESETS.length, 4);
  const ids = new Set(AMBIENCE_PRESETS.map((p) => p.id));
  assert.equal(ids.size, 4);
  assert.equal(ids.has(DEFAULT_AMBIENCE_ID), true);

  assert.equal(normalizeAmbienceId('rain-canvas'), 'rain-canvas');
  assert.equal(normalizeAmbienceId('hearth-crackle'), 'hearth-crackle');
  assert.equal(normalizeAmbienceId('summer-meadow'), 'summer-meadow');
  assert.equal(normalizeAmbienceId('unknown'), DEFAULT_AMBIENCE_ID);
  assert.equal(normalizeAmbienceId(null), DEFAULT_AMBIENCE_ID);

  const controller = createNightHushController();
  assert.equal(controller.getState().ambience, DEFAULT_AMBIENCE_ID);

  controller.start(0.65, 'rain-canvas');
  assert.equal(controller.getState().ambience, 'rain-canvas');
  assert.equal(controller.getState().volume, 0.65);

  // Calling start while already running updates ambience cleanly
  controller.start(0.55, 'summer-meadow');
  assert.equal(controller.getState().ambience, 'summer-meadow');
  assert.equal(controller.getState().volume, 0.55);

  controller.setAmbience('hearth-crackle');
  assert.equal(controller.getState().ambience, 'hearth-crackle');

  controller.setAmbience('invalid-id');
  assert.equal(controller.getState().ambience, DEFAULT_AMBIENCE_ID);

  controller.dispose();
});

test('getAmbienceAcousticProfile returns distinct bed types and signature layers for all 4 presets', () => {
  const profiles = AMBIENCE_PRESETS.map((preset) => getAmbienceAcousticProfile(preset.id));
  const bedTypes = new Set(profiles.map((p) => p.bedType));
  const bands = new Set(profiles.map((p) => p.frequencyBand));

  assert.equal(bedTypes.size, 4);
  assert.equal(bands.size, 4);

  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));
  assert.equal(byId['night-hush'].hasChimes, true);
  assert.equal(byId['rain-canvas'].hasRainPatter, true);
  assert.equal(byId['hearth-crackle'].hasCrackle, true);
  assert.equal(byId['summer-meadow'].hasCrickets, true);

  // Unknown IDs fall back safely to default profile
  assert.deepEqual(
    getAmbienceAcousticProfile('nonexistent'),
    getAmbienceAcousticProfile(DEFAULT_AMBIENCE_ID),
  );
});
