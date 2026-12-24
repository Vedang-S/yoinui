import assert from 'node:assert/strict';
import test from 'node:test';
import { createUiSoundEngine, UI_SOUND_KINDS } from './uiSounds.js';

test('createUiSoundEngine defaults enabled, toggles cleanly, and degrades safely without Web Audio', () => {
  assert.ok(UI_SOUND_KINDS.includes('stitch-open'));
  assert.ok(UI_SOUND_KINDS.includes('stitch-complete'));

  const sfx = createUiSoundEngine();
  assert.equal(sfx.isEnabled(), true);

  // Without AudioContext in Node, every cue returns false without throwing
  assert.equal(sfx.playTap(), false);
  assert.equal(sfx.playPageTurn(), false);
  assert.equal(sfx.playStitchOpen(), false);
  assert.equal(sfx.playStitchComplete(), false);
  assert.equal(sfx.playUnstitch(), false);

  sfx.setEnabled(false);
  assert.equal(sfx.isEnabled(), false);
  assert.equal(sfx.playTap(), false);

  sfx.setEnabled(true);
  assert.equal(sfx.isEnabled(), true);
  sfx.dispose();
});
