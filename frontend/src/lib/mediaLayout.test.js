import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCanvasPhotoTransform,
  applyPhotoTransform,
  createCanvasPhotoLayout,
  cyclePhotoAlign,
  cyclePhotoSize,
  cyclePhotoTilt,
  DEFAULT_PHOTO_LAYOUT,
  getPhotoRotationDeg,
  hasCustomPhotoTransform,
  normalizePhotoLayout,
  resetCanvasPhotoTransform,
  resetPhotoTransform,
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

test('clamps, applies, detects, and resets freeform photo transform values', () => {
  assert.equal(hasCustomPhotoTransform(DEFAULT_PHOTO_LAYOUT), false);

  const clamped = applyPhotoTransform(DEFAULT_PHOTO_LAYOUT, {
    offsetX: 250,
    offsetY: -190,
    scale: 3.5,
    angleDeg: -72,
  });

  assert.equal(clamped.offsetX, 120);
  assert.equal(clamped.offsetY, -80);
  assert.equal(clamped.scale, 2.0);
  assert.equal(clamped.angleDeg, -72);
  assert.equal(hasCustomPhotoTransform(clamped), true);
  assert.equal(getPhotoRotationDeg(clamped), -75);

  const reset = resetPhotoTransform(clamped);
  assert.equal(reset.offsetX, 0);
  assert.equal(reset.offsetY, 0);
  assert.equal(reset.scale, 1);
  assert.equal(reset.angleDeg, 0);
  assert.equal(hasCustomPhotoTransform(reset), false);
});

test('creates, clamps, updates, and resets in-canvas photo layouts', () => {
  const first = createCanvasPhotoLayout(0);
  assert.equal(first.inCanvas, true);
  assert.equal(first.canvasWidthPct, 54);
  assert.equal(first.tiltDeg, 0);
  assert.ok(first.canvasX >= 20 && first.canvasX <= 80);
  assert.ok(first.canvasY >= 22 && first.canvasY <= 78);

  const clamped = applyCanvasPhotoTransform(first, {
    canvasX: 150,
    canvasY: -5,
    canvasWidthPct: 120,
    scale: 0.2,
    angleDeg: 80,
    turnDeg: 90,
  });
  assert.equal(clamped.inCanvas, true);
  assert.equal(clamped.canvasX, 92);
  assert.equal(clamped.canvasY, 10);
  assert.equal(clamped.canvasWidthPct, 88);
  assert.equal(clamped.scale, 0.4);
  assert.equal(clamped.angleDeg, 80);
  assert.equal(clamped.turnDeg, 90);

  const reset = resetCanvasPhotoTransform(clamped);
  assert.deepEqual(
    {
      inCanvas: reset.inCanvas,
      canvasX: reset.canvasX,
      canvasY: reset.canvasY,
      canvasWidthPct: reset.canvasWidthPct,
      scale: reset.scale,
      angleDeg: reset.angleDeg,
      turnDeg: reset.turnDeg,
      tiltDeg: reset.tiltDeg,
    },
    {
      inCanvas: true,
      canvasX: 50,
      canvasY: 50,
      canvasWidthPct: 54,
      scale: 1,
      angleDeg: 0,
      turnDeg: 0,
      tiltDeg: 0,
    },
  );
});
