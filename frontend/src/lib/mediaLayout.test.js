import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCanvasPhotoTransform,
  createCanvasPhotoLayout,
  DEFAULT_PHOTO_LAYOUT,
  getPhotoRotationDeg,
  normalizePhotoLayout,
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
  assert.equal(getPhotoRotationDeg(custom), 282);
});

test('creates, clamps, and updates in-canvas photo layouts', () => {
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
});
