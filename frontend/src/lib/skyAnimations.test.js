import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKGROUND_ANIMATION_OPTIONS,
  buildMotionScene,
  buildPeriodicMotionEvent,
  getDefaultMotionForAmbientKind,
  resolveAmbientMotion,
} from './skyAnimations.js';

test('BACKGROUND_ANIMATION_OPTIONS exposes 10 living animations plus none', () => {
  const living = BACKGROUND_ANIMATION_OPTIONS.filter((opt) => opt.id !== 'none');
  assert.equal(living.length, 10);
  assert.ok(BACKGROUND_ANIMATION_OPTIONS.some((opt) => opt.id === 'none'));
});

test('resolveAmbientMotion respects override > theme motion > inferred ambient kind', () => {
  assert.equal(
    resolveAmbientMotion({ kind: 'stitched-night-sky', motion: 'shooting-stars' }, 'fireflies'),
    'fireflies',
  );
  assert.equal(
    resolveAmbientMotion({ kind: 'pressed-botanicals', motion: 'rain-threads' }, null),
    'rain-threads',
  );
  assert.equal(
    resolveAmbientMotion({ kind: 'cocoa-hearth' }, null),
    getDefaultMotionForAmbientKind('cocoa-hearth'),
  );
  assert.equal(
    resolveAmbientMotion({ kind: 'stitched-night-sky', shootingStars: false }, null),
    'none',
  );
  assert.equal(resolveAmbientMotion(null, null), 'none');
  assert.equal(resolveAmbientMotion(null, 'soft-snow'), 'soft-snow');
});

test('buildMotionScene builds deterministic non-empty specs for all 10 living animations and none', () => {
  for (const option of BACKGROUND_ANIMATION_OPTIONS) {
    const scene = buildMotionScene(option.id, 390, 844, 421);
    assert.equal(scene.kind, option.id);
    if (option.id === 'shooting-stars') {
      assert.ok(scene.starfield.far.length > 0);
    } else if (option.id === 'fireflies') {
      assert.equal(scene.fireflies.length, 18);
    } else if (option.id === 'drifting-petals') {
      assert.equal(scene.motes.length, 26);
    } else if (option.id === 'soft-snow') {
      assert.equal(scene.flakes.length, 34);
    } else if (option.id === 'rain-threads') {
      assert.equal(scene.drops.length, 22);
      assert.equal(scene.ripples.length, 6);
    } else if (option.id === 'hearth-embers') {
      assert.equal(scene.embers.length, 24);
      assert.equal(scene.wisps.length, 5);
    } else if (option.id === 'floating-lanterns') {
      assert.equal(scene.lanterns.length, 7);
    } else if (option.id === 'dandelion-seeds') {
      assert.equal(scene.seeds.length, 12);
    } else if (option.id === 'tide-ripples') {
      assert.equal(scene.rings.length, 8);
      assert.equal(scene.dashes.length, 16);
    } else if (option.id === 'glimmer-motes') {
      assert.equal(scene.motes.length, 26);
    }
  }
});

test('buildPeriodicMotionEvent returns specs for sweeping animations and null otherwise', () => {
  assert.equal(buildPeriodicMotionEvent('drifting-petals', 390, 844, 17).kind, 'petal');
  assert.equal(buildPeriodicMotionEvent('dandelion-seeds', 390, 844, 17).kind, 'dandelion');
  assert.equal(buildPeriodicMotionEvent('hearth-embers', 390, 844, 17).kind, 'ember-arc');
  assert.equal(buildPeriodicMotionEvent('none', 390, 844, 17), null);
});
