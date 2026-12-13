import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConstellationInstance,
  buildMoonLitPolygon,
  buildPersonalConstellationEdges,
  buildStarfield,
  CONSTELLATION_TEMPLATES,
  getConstellationZones,
  getMoonDateForMonth,
  getMoonPhase,
} from './skyCraft.js';

test('getMoonPhase tracks New Moon, First Quarter, Full Moon, and Last Quarter accurately', () => {
  const newMoon = getMoonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14, 0)));
  assert.equal(newMoon.name, 'new');
  assert.ok(newMoon.illumination <= 0.01);

  const firstQuarter = getMoonPhase(new Date(Date.UTC(2000, 0, 14, 3, 25, 0)));
  assert.equal(firstQuarter.name, 'first-quarter');
  assert.equal(firstQuarter.waxing, true);
  assert.ok(firstQuarter.illumination > 0.45 && firstQuarter.illumination < 0.55);

  const fullMoon = getMoonPhase(new Date(Date.UTC(2000, 0, 21, 12, 36, 0)));
  assert.equal(fullMoon.name, 'full');
  assert.ok(fullMoon.illumination >= 0.99);

  const lastQuarter = getMoonPhase(new Date(Date.UTC(2000, 0, 28, 21, 47, 0)));
  assert.equal(lastQuarter.name, 'last-quarter');
  assert.equal(lastQuarter.waxing, false);
  assert.ok(lastQuarter.illumination > 0.45 && lastQuarter.illumination < 0.55);
});

test('getMoonDateForMonth uses today when viewing current month and 15th otherwise', () => {
  const today = { monthKey: '2026-12', year: 2026, month: 12, day: 14 };
  const current = getMoonDateForMonth('2026-12', today);
  assert.equal(current.getFullYear(), 2026);
  assert.equal(current.getMonth(), 11);
  assert.equal(current.getDate(), 14);

  const past = getMoonDateForMonth('2026-11', today);
  assert.equal(past.getFullYear(), 2026);
  assert.equal(past.getMonth(), 10);
  assert.equal(past.getDate(), 15);
});

test('buildMoonLitPolygon returns null on new moon, full circle on full, and oriented crescents', () => {
  assert.equal(buildMoonLitPolygon(100, 100, 20, 0), null);

  const full = buildMoonLitPolygon(100, 100, 20, 0.5);
  assert.ok(Array.isArray(full) && full.length === 24);

  const waxingCrescent = buildMoonLitPolygon(100, 100, 20, 0.125);
  assert.ok(Array.isArray(waxingCrescent) && waxingCrescent.length > 10);
  for (const [x] of waxingCrescent) {
    assert.ok(x >= 100, `Expected waxing crescent point x=${x} >= 100`);
  }

  const waningCrescent = buildMoonLitPolygon(100, 100, 20, 0.875);
  assert.ok(Array.isArray(waningCrescent) && waningCrescent.length > 10);
  for (const [x] of waningCrescent) {
    assert.ok(x <= 100, `Expected waning crescent point x=${x} <= 100`);
  }
});

test('getConstellationZones lays out 4 mobile zones and 6 desktop side-margin zones', () => {
  const mobile = getConstellationZones(390, 844);
  assert.equal(mobile.length, 4);
  assert.ok(mobile.some((z) => z.isHero));

  const desktop = getConstellationZones(1280, 800);
  assert.equal(desktop.length, 6);
  const colLeft = (1280 - 460) / 2;
  const colRight = colLeft + 460;
  for (const zone of desktop) {
    assert.ok(
      zone.x < colLeft || zone.x > colRight,
      `Desktop zone ${zone.id} x=${zone.x} should sit outside [${colLeft}, ${colRight}]`,
    );
  }

  const inst = buildConstellationInstance({
    template: CONSTELLATION_TEMPLATES[0],
    zone: desktop[0],
    seed: 1234,
    instanceId: 'slot-0-g0',
  });
  assert.equal(inst.nodes.length, CONSTELLATION_TEMPLATES[0].nodes.length);
  assert.equal(inst.edges.length, CONSTELLATION_TEMPLATES[0].edges.length);
});

test('buildStarfield produces exact count across far dots and mid cross stitches within bleed bounds', () => {
  const { far, mid } = buildStarfield(390, 844, 515, 42);
  assert.equal(far.length + mid.length, 42);
  assert.ok(far.length > 0 && mid.length > 0);
  for (const s of [...far, ...mid]) {
    assert.ok(s.x >= -48 && s.x <= 390 + 48);
    assert.ok(s.y >= 18 && s.y <= 844 - 18);
  }
});

test('buildPersonalConstellationEdges connects nearby clusters, avoids cycles, and skips opposite corners', () => {
  assert.deepEqual(buildPersonalConstellationEdges([]), []);
  assert.deepEqual(
    buildPersonalConstellationEdges([{ day: 1, col: 0, row: 0, x: 10, y: 10, seed: 11 }]),
    [],
  );

  // Nearby triangle -> spanning tree has 2 edges (no cycle)
  const cluster = [
    { day: 2, col: 1, row: 1, x: 60, y: 80, seed: 101 },
    { day: 3, col: 2, row: 1, x: 120, y: 82, seed: 202 },
    { day: 9, col: 1, row: 2, x: 62, y: 148, seed: 303 },
  ];
  const clusterEdges = buildPersonalConstellationEdges(cluster);
  assert.equal(clusterEdges.length, 2);

  // Opposite far corners should remain open cloth rather than spanning a giant diagonal
  const farApart = [
    { day: 1, col: 0, row: 0, x: 20, y: 20, seed: 11 },
    { day: 31, col: 6, row: 4, x: 360, y: 360, seed: 99 },
  ];
  assert.equal(buildPersonalConstellationEdges(farApart).length, 0);
});
