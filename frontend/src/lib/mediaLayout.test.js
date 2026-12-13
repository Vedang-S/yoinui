import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cyclePhotoAlign,
  cyclePhotoSize,
  cyclePhotoTilt,
  DEFAULT_PHOTO_LAYOUT,
  getPhotoRotationDeg,
  normalizePhotoLayout,
  turnPhoto90,
} from './mediaLayout.js';

test('normalizePhotoLayout supplies defaults and preserves future keys', () => {
  assert.deepEqual(normalizePhotoLayout(null), DEFAULT_PHOTO_LAYOUT);

  const custom = normalizePhotoLayout({
    align: 'invalid',
    size: 'large',
    tiltDeg: 40,
    turnDeg: 270,
    xPct: 32,
  });

  assert.equal(custom.align, 'center');
  assert.equal(custom.size, 'medium');
  assert.equal(custom.tiltDeg, 12);
  assert.equal(custom.turnDeg, 270);
  assert.equal(custom.xPct, 32);
});

test('cycles align, size, tilt, and 90-degree turns cleanly', () => {
  let layout = { ...DEFAULT_PHOTO_LAYOUT };
  assert.equal(layout.align, 'center');
  layout = cyclePhotoAlign(layout);
  assert.equal(layout.align, 'right');
  layout = cyclePhotoAlign(layout);
  assert.equal(layout.align, 'left');

  assert.equal(layout.size, 'medium');
  layout = cyclePhotoSize(layout);
  assert.equal(layout.size, 'full');
  layout = cyclePhotoSize(layout);
  assert.equal(layout.size, 'small');

  assert.equal(layout.tiltDeg, -3);
  layout = cyclePhotoTilt(layout);
  assert.equal(layout.tiltDeg, 0);
  layout = cyclePhotoTilt(layout);
  assert.equal(layout.tiltDeg, 3);
  layout = cyclePhotoTilt(layout);
  assert.equal(layout.tiltDeg, -3);

  layout = turnPhoto90(layout);
  assert.equal(layout.turnDeg, 90);
  assert.equal(getPhotoRotationDeg(layout), 87);
  layout = turnPhoto90(turnPhoto90(turnPhoto90(layout)));
  assert.equal(layout.turnDeg, 0);
});
