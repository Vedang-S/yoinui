import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBotanicalScene,
  buildCandyCaneGeometry,
  buildCocoaHearthScene,
  buildCocoaMugGeometry,
  buildDriftingPetalSpec,
  getAsymmetricMotifZones,
} from './skyMotifs.js';

test('getAsymmetricMotifZones produces 5 mobile and 6 non-mirrored desktop zones', () => {
  const mobile = getAsymmetricMotifZones(390, 844, 421);
  assert.equal(mobile.length, 5);
  assert.ok(new Set(mobile.map((z) => z.scale)).size >= 3);

  const desktop = getAsymmetricMotifZones(1280, 800, 421);
  assert.equal(desktop.length, 6);
  // Ensure left/right top anchors aren't identically mirrored in height
  assert.ok(Math.abs(desktop[0].y - desktop[3].y) > 40);
});

test('buildBotanicalScene builds 5 varied templates, breathing sun-motes, and breeze petals', () => {
  const mobile = buildBotanicalScene(390, 844, 421, {
    constellationOpacityMin: 0.28,
    constellationOpacityMax: 0.48,
    starfieldCount: 28,
  });
  assert.equal(mobile.botanicals.length, 5);
  assert.equal(mobile.emblem.petals.length, 8);
  assert.equal(mobile.farFlecks.length, 28);
  assert.ok(mobile.farFlecks.some((f) => f.isGoldMote));

  for (const bot of mobile.botanicals) {
    assert.ok(bot.stemPts.length >= 4);
    assert.ok(bot.leaves.length >= 3 || bot.berries.length >= 2);
    assert.ok(bot.opacity >= 0.28 && bot.opacity <= 0.48);
  }
  for (const f of mobile.farFlecks) {
    assert.ok(f.x >= -48 && f.x <= 390 + 48);
    assert.ok(f.y >= 24 && f.y <= 844 - 24);
  }

  const petal = buildDriftingPetalSpec(390, 844, 777);
  assert.ok(petal.petalPts.length >= 5);
  assert.ok(petal.durationMs >= 5000);
});

test('buildCocoaHearthScene generates 4 varied motifs, full steaming cocoa mug, and drifting snow', () => {
  const cane = buildCandyCaneGeometry(1, -1);
  assert.ok(cane.leftRail.length >= 10);
  assert.ok(cane.stripes.length >= 5);

  const mug = buildCocoaMugGeometry();
  assert.ok(mug.bodyPts.length >= 6);
  assert.ok(mug.handlePts.length >= 4);
  assert.ok(mug.cocoaPts.length >= 10);
  assert.equal(mug.marshmallows.length, 2);
  assert.equal(mug.wisps.length, 3);

  const mobile = buildCocoaHearthScene(390, 844, 901, { starfieldCount: 36 });
  assert.equal(mobile.motifs.length, 5);
  const seenKinds = new Set(mobile.motifs.map((m) => m.kind));
  assert.ok(seenKinds.has('candy-cane'));
  assert.ok(seenKinds.has('peppermint-sweet'));
  assert.ok(seenKinds.has('cinnamon-bundle'));
  assert.ok(seenKinds.has('spice-star'));
  assert.equal(mobile.mug.marshmallows.length, 2);
  assert.equal(mobile.snowFlecks.length, 36);

  for (const s of mobile.snowFlecks) {
    assert.ok(s.x >= -48 && s.x <= 390 + 48);
    assert.ok(s.y >= 22 && s.y <= 844 - 22);
  }
});
