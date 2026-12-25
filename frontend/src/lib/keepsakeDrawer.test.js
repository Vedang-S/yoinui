import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildThreadTapestry,
  buildYearQuilt,
  countKeepsakeCategories,
  filterKeepsakeEntries,
  formatRelativeBackupAge,
  getKeepCloseConflict,
  getMonthEndUnsealDateKey,
  getOnThisDayEchoes,
  getWarmTimeGreeting,
  getYearRevealStars,
  isEntrySealed,
  pickPageVariations,
  pickRandomEntry,
  YEAR_REVEAL_VARIATIONS,
} from './keepsakeDrawer.js';

const SAMPLE_ENTRIES = [
  {
    dateKey: '2026-12-25',
    monthKey: '2026-12',
    day: 25,
    seed: 11,
    text: 'Warm soup on a chilly evening',
    sharedWithFriends: true,
    favourite: true,
  },
  {
    dateKey: '2026-11-04',
    monthKey: '2026-11',
    day: 4,
    seed: 22,
    text: 'Long walk by the canal',
    sharedWithFriends: false,
    favourite: false,
  },
  {
    dateKey: '2025-08-19',
    monthKey: '2025-08',
    day: 19,
    seed: 33,
    text: 'Rain on the porch roof',
    sharedWithFriends: false,
    favourite: false,
  },
];

const SAMPLE_MEDIA = {
  '2026-12-25': { hasPhoto: true, hasVideo: false, hasVoice: false, hasSketch: true },
  '2026-11-04': { hasPhoto: false, hasVideo: false, hasVoice: true, hasSketch: false },
};

test('buildYearQuilt groups years newest-first with month cloth metadata', () => {
  const quilt = buildYearQuilt(
    SAMPLE_ENTRIES,
    [{ monthKey: '2026-11', themeId: 'parchment-twilight' }],
    '2026-12',
  );
  assert.deepEqual(quilt.years, [2026, 2025]);
  assert.equal(quilt.byYear[2026].length, 12);

  const nov2026 = quilt.byYear[2026].find((tile) => tile.monthKey === '2026-11');
  assert.equal(nov2026.themeId, 'parchment-twilight');
  assert.equal(nov2026.starCount, 1);

  const dec2026 = quilt.byYear[2026].find((tile) => tile.monthKey === '2026-12');
  assert.equal(dec2026.hasFavourite, true);
  assert.equal(dec2026.stars.length, 1);
});

test('filterKeepsakeEntries filters by query and category newest-first', () => {
  const all = filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA);
  assert.deepEqual(
    all.map((item) => item.dateKey),
    ['2026-12-25', '2026-11-04', '2025-08-19'],
  );

  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { query: 'canal' }).length,
    1,
  );
  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { query: 'december' }).length,
    1,
  );
  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { filter: 'voice' })[0].dateKey,
    '2026-11-04',
  );
  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { filter: 'scrapbook' })[0]
      .dateKey,
    '2026-12-25',
  );
  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { filter: 'shared' })[0].dateKey,
    '2026-12-25',
  );
  assert.equal(
    filterKeepsakeEntries(SAMPLE_ENTRIES, SAMPLE_MEDIA, { filter: 'favourite' })[0]
      .dateKey,
    '2026-12-25',
  );
});

test('pickRandomEntry avoids excluded date when multiple entries exist', () => {
  assert.equal(pickRandomEntry([]), null);
  const picked = pickRandomEntry(SAMPLE_ENTRIES, '2026-12-25', () => 0);
  assert.equal(picked.dateKey, '2026-11-04');
  assert.equal(
    pickRandomEntry([SAMPLE_ENTRIES[0]], '2026-12-25', () => 0).dateKey,
    '2026-12-25',
  );
});

test('formatRelativeBackupAge formats calm backup age copy', () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  assert.equal(formatRelativeBackupAge(null, now), 'No encrypted backup yet');
  assert.equal(formatRelativeBackupAge(now - 2 * 3_600_000, now), 'Backed up today');
  assert.equal(
    formatRelativeBackupAge(now - 26 * 3_600_000, now),
    'Backed up yesterday',
  );
  assert.equal(
    formatRelativeBackupAge(now - 5 * 86_400_000, now),
    'Backed up 5 days ago',
  );
  assert.match(
    formatRelativeBackupAge(now - 45 * 86_400_000, now),
    /^Backed up /,
  );
});

test('countKeepsakeCategories aggregates counts accurately', () => {
  assert.deepEqual(countKeepsakeCategories(SAMPLE_ENTRIES, SAMPLE_MEDIA), {
    total: 3,
    scrapbook: 1,
    media: 1,
    voice: 1,
    shared: 1,
    favourite: 1,
  });
});

test('getWarmTimeGreeting returns calm greetings across local hours', () => {
  assert.equal(getWarmTimeGreeting(new Date(2026, 11, 25, 1, 0)), 'Late night sky');
  assert.equal(getWarmTimeGreeting(new Date(2026, 11, 25, 9, 0)), 'Quiet morning');
  assert.equal(getWarmTimeGreeting(new Date(2026, 11, 25, 14, 0)), 'Warm afternoon');
  assert.equal(getWarmTimeGreeting(new Date(2026, 11, 25, 19, 0)), 'Cozy evening');
  assert.equal(getWarmTimeGreeting(new Date(2026, 11, 25, 22, 0)), 'Quiet night');
});

test('sealed day helpers handle month rollovers, concealment, and random jar exclusion', () => {
  assert.equal(getMonthEndUnsealDateKey('2026-11-15'), '2026-12-01');
  assert.equal(getMonthEndUnsealDateKey('2026-12-25'), '2027-01-01');

  const sealed = {
    dateKey: '2026-12-20',
    monthKey: '2026-12',
    text: 'Secret surprise',
    sealedUntil: '2027-01-01',
  };
  assert.equal(isEntrySealed(sealed, '2026-12-25'), true);
  assert.equal(isEntrySealed(sealed, '2027-01-01'), false);

  assert.equal(
    filterKeepsakeEntries([sealed], {}, { query: 'secret', todayDateKey: '2026-12-25' })
      .length,
    0,
  );
  assert.equal(
    pickRandomEntry([sealed], null, () => 0, '2026-12-25'),
    null,
  );
});

test('getOnThisDayEchoes, getYearRevealStars, and buildThreadTapestry work cleanly', () => {
  const entries = [
    {
      dateKey: '2024-12-25',
      monthKey: '2024-12',
      text: 'Two winters ago',
      threadId: 'gold',
      favourite: false,
    },
    {
      dateKey: '2025-12-25',
      monthKey: '2025-12',
      text: 'Last winter',
      threadId: 'linen',
      favourite: true,
    },
    {
      dateKey: '2026-11-02',
      monthKey: '2026-11',
      text: 'Autumn walk',
      threadId: 'sage',
      favourite: false,
    },
    {
      dateKey: '2026-12-03',
      monthKey: '2026-12',
      text: 'Quiet cocoa',
      threadId: 'rose',
      favourite: false,
    },
  ];

  const echoes = getOnThisDayEchoes(entries, '2026-12-25');
  assert.deepEqual(
    echoes.map((e) => ({ dateKey: e.dateKey, yearsAgo: e.yearsAgo })),
    [
      { dateKey: '2025-12-25', yearsAgo: 1 },
      { dateKey: '2024-12-25', yearsAgo: 2 },
    ],
  );

  const reveal2025 = getYearRevealStars(entries, 2025, '2026-12-25');
  assert.equal(reveal2025.mode, 'favourites');
  assert.equal(reveal2025.stars.length, 1);

  const reveal2026 = getYearRevealStars(entries, 2026, '2026-12-25');
  assert.equal(reveal2026.mode, 'highlights');
  assert.equal(reveal2026.stars.length, 2);

  const tapestry = buildThreadTapestry(entries, 2026, (id) => `color:${id}`);
  assert.deepEqual(
    tapestry.map((t) => t.color),
    ['color:sage', 'color:rose'],
  );
});

test('getKeepCloseConflict detects another kept-close star in the same month', () => {
  const current = {
    dateKey: '2026-12-18',
    monthKey: '2026-12',
    favourite: false,
  };
  const existingFav = {
    dateKey: '2026-12-04',
    monthKey: '2026-12',
    favourite: true,
  };
  const otherMonthFav = {
    dateKey: '2026-11-04',
    monthKey: '2026-11',
    favourite: true,
  };

  assert.equal(getKeepCloseConflict(current, null), null);
  assert.equal(getKeepCloseConflict(current, otherMonthFav), null);
  assert.equal(
    getKeepCloseConflict({ ...current, favourite: true }, existingFav),
    null,
  );
  assert.equal(getKeepCloseConflict(existingFav, existingFav), null);
  assert.equal(getKeepCloseConflict(current, existingFav), existingFav);
});

test('pickPageVariations picks from 12 variations without adjacent duplicates', () => {
  assert.equal(YEAR_REVEAL_VARIATIONS.length, 12);
  let step = 0;
  const sequence = pickPageVariations(18, () => {
    step += 1;
    return (step * 0.13) % 1;
  });
  assert.equal(sequence.length, 18);
  for (let i = 0; i < sequence.length; i += 1) {
    assert.ok(YEAR_REVEAL_VARIATIONS.includes(sequence[i]));
    if (i > 0) {
      assert.notEqual(sequence[i], sequence[i - 1]);
    }
  }
});
