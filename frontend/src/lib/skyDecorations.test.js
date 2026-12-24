import assert from 'node:assert/strict';
import test from 'node:test';
import rough from 'roughjs';
import {
  buildThemedDecorationScene,
  BUILTIN_DECORATION_OPTIONS,
  EXTENDED_DECORATION_KINDS,
} from './skyDecorations.js';

const DARK_COLORS = {
  cloth: '#16231d',
  thread: '#e7e4d8',
  threadSoft: '#9fb0a4',
  threadGold: '#d9a966',
};

const LIGHT_COLORS = {
  cloth: '#e4e2d8',
  thread: '#202c3d',
  threadSoft: '#4c5860',
  threadGold: '#8a5d24',
};

test('BUILTIN_DECORATION_OPTIONS exposes 10 built-in decorations plus plain cloth', () => {
  const nonPlain = BUILTIN_DECORATION_OPTIONS.filter((opt) => opt.id !== 'none');
  assert.equal(nonPlain.length, 10);
  assert.ok(BUILTIN_DECORATION_OPTIONS.some((opt) => opt.id === 'none'));
  assert.equal(EXTENDED_DECORATION_KINDS.size, 7);
});

test('buildThemedDecorationScene builds living motifs and hero emblems for all 7 new kinds', () => {
  const generator = rough.generator();

  for (const kind of EXTENDED_DECORATION_KINDS) {
    const mobile = buildThemedDecorationScene(
      kind,
      390,
      844,
      521,
      {},
      null,
      generator,
      DARK_COLORS,
    );
    assert.equal(mobile.kind, kind);
    assert.equal(mobile.motifs.length, 5);
    assert.ok(mobile.emblem.paths.length > 0, `Expected emblem paths for ${kind}`);

    for (const motif of mobile.motifs) {
      assert.ok(motif.paths.length > 0, `Expected motif paths for ${kind}`);
      assert.ok(motif.lifeDurSec >= 24 && motif.lifeDurSec <= 34);
      assert.ok(motif.instanceId.startsWith(kind));
    }

    if (kind === 'tea-garden') {
      assert.equal(mobile.emblem.wisps.length, 3);
    }

    const desktop = buildThemedDecorationScene(
      kind,
      1280,
      800,
      521,
      {},
      null,
      generator,
      LIGHT_COLORS,
    );
    assert.equal(desktop.motifs.length, 6);
  }
});
