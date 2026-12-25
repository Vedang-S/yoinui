import { getMonthMetadata, shiftMonthKey } from '../lib/keepsakeDate.js';
import { getMonthEndUnsealDateKey } from '../lib/keepsakeDrawer.js';
import { getStarSeed } from '../lib/starField.js';
import { listThemes } from '../themes/registry.js';
import { db } from './database.js';

const SAMPLE_LINES = [
  'Made cardamom tea and sat by the window while the rain cooled the street.',
  'Found an old train ticket tucked inside a library book.',
  'Walked home slowly after dusk and caught the smell of baking bread.',
  'Finished the last chapter before dinner with zero rush.',
  'A friend sent a voice message out of the blue just to check in.',
  'Fresh sheets on the bed and a quiet bedroom.',
  'Watched the light turn copper across the rooftops for ten minutes.',
  'Cooked soup from whatever was left in the fridge and it turned out right.',
  'Heard someone playing acoustic guitar down the lane.',
  'Slept early without setting an alarm.',
  'Clean mug, warm wool socks, and an unhurried morning.',
  'Shared oranges on the balcony after work.',
  'Found a shortcut through the park with taller trees.',
  'Fixed a wobbly chair leg that had been bothering me all month.',
  'Kept a paper star folded from a café receipt.',
  'Evening mist curled right along the garden wall.',
];

const SAMPLE_THREADS = ['linen', 'gold', 'rose', 'sage', 'mist', 'clay'];

const SAMPLE_TIMES = [
  '21:14',
  '22:38',
  '19:45',
  '08:20',
  '23:12',
  '00:42',
  '18:05',
  '20:51',
  '01:18',
  '17:30',
];

function buildSampleDateKey(monthKey, day) {
  return `${monthKey}-${String(day).padStart(2, '0')}`;
}

function buildSampleSketch(variant = 0) {
  if (variant === 1) {
    return {
      strokes: [
        {
          id: 'dev-s-a1',
          color: 'threadGold',
          width: 2.0,
          points: [
            [18, 62],
            [32, 54],
            [48, 60],
            [66, 48],
            [82, 55],
          ],
        },
        {
          id: 'dev-s-a2',
          color: 'thread',
          width: 1.8,
          points: [
            [24, 30],
            [34, 24],
            [46, 28],
          ],
        },
      ],
      stickers: [
        { id: 'dev-st-a1', kind: 'mug', x: 50, y: 40, scale: 1.2, tiltDeg: -6, color: 'threadGold' },
        { id: 'dev-st-a2', kind: 'spark', x: 74, y: 28, scale: 0.95, tiltDeg: 10, color: 'thread' },
      ],
    };
  }
  return {
    strokes: [
      {
        id: 'dev-s-b1',
        color: 'threadGold',
        width: 2.1,
        points: [
          [16, 48],
          [28, 36],
          [42, 46],
          [58, 30],
          [76, 42],
        ],
      },
      {
        id: 'dev-s-b2',
        color: 'threadSoft',
        width: 1.6,
        points: [
          [22, 68],
          [40, 74],
          [60, 68],
          [78, 74],
        ],
      },
    ],
    stickers: [
      { id: 'dev-st-b1', kind: 'crescent', x: 30, y: 26, scale: 1.15, tiltDeg: -10, color: 'threadGold' },
      { id: 'dev-st-b2', kind: 'star', x: 64, y: 24, scale: 1.0, tiltDeg: 8, color: 'thread' },
      { id: 'dev-st-b3', kind: 'leaf', x: 78, y: 60, scale: 0.95, tiltDeg: 18, color: 'threadSoft' },
    ],
  };
}

function buildEchoDateKey(year, month, day) {
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const meta = getMonthMetadata(monthKey);
  const safeDay = Math.min(day, meta.daysInMonth);
  return { monthKey, day: safeDay, dateKey: buildSampleDateKey(monthKey, safeDay) };
}

/**
 * Seeds a rich dev test sky showcasing every Yoinui feature:
 * - Current & past months with distinct built-in cloth themes
 * - Favourite stars (echo star + twinkling sparkles)
 * - Sealed ribbon stars (mutually exclusive with friend sharing)
 * - Scrapbook drawings + handmade stickers
 * - Friend-shared 2-star companions (including scrapbook star unroll) & solo friend star
 * - Multi-year "On this day" echoes, sliding year quilt, thread tapestry & Year Reveal
 *
 * Never overwrites today's entry or any real user-written entry.
 */
export async function seedTestSky(today, themeId) {
  const builtInThemeIds = listThemes()
    .filter((item) => !item.isCustom)
    .map((item) => item.id);
  const themePool = builtInThemeIds.length > 0 ? builtInThemeIds : [themeId].filter(Boolean);

  const targets = [];

  // Current month (strictly before today)
  const currentDays = [2, 4, 7, 9, 11, 14, 17, 20, 22].filter((d) => d < today.day);
  const favCurrentDay = currentDays.includes(4) ? 4 : currentDays[0];
  const sealedCurrentDay = currentDays.includes(9)
    ? 9
    : currentDays.length > 2
      ? currentDays[2]
      : null;
  const scrapbookDays = new Set(
    [currentDays[0], currentDays[currentDays.length - 1]].filter(Boolean),
  );
  const sharedDays = new Set(
    currentDays.filter((d) => d !== sealedCurrentDay).slice(0, 2),
  );

  for (const d of currentDays) {
    targets.push({
      monthKey: today.monthKey,
      day: d,
      favourite: d === favCurrentDay,
      sealedUntil:
        d === sealedCurrentDay ? getMonthEndUnsealDateKey(today.dateKey) : null,
      withSketch: scrapbookDays.has(d),
      sketchVariant: d === currentDays[0] ? 0 : 1,
      sharedWithFriends: sharedDays.has(d),
      themeSlot: 0,
    });
  }

  // Previous 5 months with 1 favourite star and distinct cloth theme per month
  const pastDayTemplates = [
    [1, 3, 5, 8, 12, 15, 18, 21, 24],
    [2, 6, 10, 14, 19, 23, 27],
    [4, 9, 13, 18, 22],
    [3, 8, 14, 21, 26],
    [5, 11, 17, 24],
  ];

  for (let offset = 1; offset <= 5; offset += 1) {
    const mk = shiftMonthKey(today.monthKey, -offset);
    const meta = getMonthMetadata(mk);
    const days = pastDayTemplates[offset - 1].filter((d) => d <= meta.daysInMonth);
    const favDay = days[Math.floor(days.length / 2)] ?? days[0];

    for (const d of days) {
      targets.push({
        monthKey: mk,
        day: d,
        favourite: d === favDay,
        sealedUntil: null,
        withSketch: offset === 1 && d === days[1],
        sketchVariant: 1,
        sharedWithFriends: offset === 1 && d === days[0],
        themeSlot: offset,
      });
    }
  }

  // Previous two years: exact "On this day" echoes + a couple of quilt stars
  const echo1 = buildEchoDateKey(today.year - 1, today.month, today.day);
  targets.push({
    monthKey: echo1.monthKey,
    day: echo1.day,
    favourite: true,
    sealedUntil: null,
    withSketch: true,
    sketchVariant: 0,
    sharedWithFriends: false,
    customText: 'One year ago tonight — warm lights along the street and zero hurry.',
    themeSlot: 1,
  });
  for (const offsetM of [-2, -5]) {
    const mk = shiftMonthKey(echo1.monthKey, offsetM);
    targets.push({
      monthKey: mk,
      day: 12,
      favourite: offsetM === -2,
      sealedUntil: null,
      withSketch: false,
      sharedWithFriends: false,
      themeSlot: Math.abs(offsetM) + 1,
    });
  }

  const echo2 = buildEchoDateKey(today.year - 2, today.month, today.day);
  targets.push({
    monthKey: echo2.monthKey,
    day: echo2.day,
    favourite: false,
    sealedUntil: null,
    withSketch: false,
    sharedWithFriends: false,
    customText: 'Two years ago — stayed up listening to rain on the balcony roof.',
    themeSlot: 2,
  });
  targets.push({
    monthKey: shiftMonthKey(echo2.monthKey, -3),
    day: 16,
    favourite: true,
    sealedUntil: null,
    withSketch: false,
    sharedWithFriends: false,
    themeSlot: 3,
  });

  const now = Date.now();
  const sketchMime = 'application/vnd.yoinui.sketch+json';

  await db.transaction('rw', db.entries, db.media, db.months, db.settings, async () => {
    const monthThemeSlots = new Map();

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      const { monthKey, day } = target;
      const dateKey = buildSampleDateKey(monthKey, day);
      if (dateKey === today.dateKey) continue;

      const existing = await db.entries.get(dateKey);
      if (existing) continue;

      const stitchedTime = SAMPLE_TIMES[i % SAMPLE_TIMES.length];
      const [yearStr, monthStr] = monthKey.split('-');
      const [hourStr, minStr] = stitchedTime.split(':');
      const timestamp = new Date(
        Number(yearStr),
        Number(monthStr) - 1,
        day,
        Number(hourStr),
        Number(minStr),
      ).getTime();

      const mediaIds = [];
      if (target.withSketch) {
        const sketch = buildSampleSketch(target.sketchVariant ?? 0);
        const mediaId = `dev-sketch-${dateKey}`;
        await db.media.put({
          id: mediaId,
          entryDateKey: dateKey,
          type: 'sketch',
          blob: new Blob([JSON.stringify(sketch)], { type: sketchMime }),
          mimeType: sketchMime,
          meta: sketch,
          createdAt: timestamp,
        });
        mediaIds.push(mediaId);
      }

      await db.entries.put({
        dateKey,
        monthKey,
        day,
        seed: getStarSeed(dateKey),
        threadId: SAMPLE_THREADS[i % SAMPLE_THREADS.length],
        text: target.customText ?? SAMPLE_LINES[i % SAMPLE_LINES.length],
        mediaIds,
        stitchedTime,
        favourite: Boolean(target.favourite),
        sealedUntil: target.sealedUntil ?? null,
        sharedWithFriends: Boolean(target.sharedWithFriends),
        createdAt: timestamp,
        updatedAt: timestamp,
        isDevSample: true,
      });

      if (!monthThemeSlots.has(monthKey)) {
        monthThemeSlots.set(monthKey, target.themeSlot ?? 0);
      }
    }

    // Assign varied built-in cloths across seeded months (skipping current month & existing choices)
    for (const [monthKey, slot] of monthThemeSlots.entries()) {
      if (monthKey === today.monthKey) continue;
      const existingMonth = await db.months.get(monthKey);
      if (!existingMonth) {
        const chosenThemeId = themePool[slot % themePool.length];
        await db.months.put({
          monthKey,
          themeId: chosenThemeId,
          createdAt: now,
          updatedAt: now,
          isDevSample: true,
        });
      }
    }

    // Seed dev friend-shared stars in local cache so 2-star companions, solo friend
    // star, and full scrapbook friend unroll are visible without a live server.
    const existingStarsRecord = await db.settings.get('friendStarsByMonth');
    const starMap =
      existingStarsRecord?.value && typeof existingStarsRecord.value === 'object'
        ? { ...existingStarsRecord.value }
        : {};

    const stripDev = (list) =>
      Array.isArray(list) ? list.filter((item) => item?.isDevSample !== true) : [];

    const curFriendStars = stripDev(starMap[today.monthKey]);
    const companionDay = currentDays[0];
    const doubleCompanionDay = currentDays.length > 2 ? currentDays[2] : null;
    const unstitchedCandidates = [6, 1, 3, 5, 8, 10, 12, 13, 15].filter(
      (d) => d < today.day && !currentDays.includes(d),
    );
    const soloFriendDay = unstitchedCandidates[0] ?? null;

    if (companionDay) {
      const dk = buildSampleDateKey(today.monthKey, companionDay);
      curFriendStars.push({
        deviceId: 'dev-friend-mina',
        displayName: 'Mina',
        friendCode: 'SKY-MINA',
        dateKey: dk,
        monthKey: today.monthKey,
        day: companionDay,
        seed: getStarSeed(`mina-${dk}`),
        threadId: 'rose',
        text: 'Found a sunny bench by the bookshop and sketched the skylight.',
        stitchedTime: '16:40',
        sketch: buildSampleSketch(0),
        updatedAt: now - 3600_000,
        isDevSample: true,
      });
    }

    if (doubleCompanionDay) {
      const dk = buildSampleDateKey(today.monthKey, doubleCompanionDay);
      curFriendStars.push({
        deviceId: 'dev-friend-mina',
        displayName: 'Mina',
        friendCode: 'SKY-MINA',
        dateKey: dk,
        monthKey: today.monthKey,
        day: doubleCompanionDay,
        seed: getStarSeed(`mina-${dk}`),
        threadId: 'gold',
        text: 'Shared cinnamon rolls with the neighbours.',
        stitchedTime: '10:15',
        sketch: null,
        updatedAt: now - 7200_000,
        isDevSample: true,
      });
      curFriendStars.push({
        deviceId: 'dev-friend-sora',
        displayName: 'Sora',
        friendCode: 'SKY-SORA',
        dateKey: dk,
        monthKey: today.monthKey,
        day: doubleCompanionDay,
        seed: getStarSeed(`sora-${dk}`),
        threadId: 'mist',
        text: 'Late train arrived right as the fog cleared.',
        stitchedTime: '22:08',
        sketch: null,
        updatedAt: now - 5400_000,
        isDevSample: true,
      });
    }

    if (soloFriendDay) {
      const dk = buildSampleDateKey(today.monthKey, soloFriendDay);
      curFriendStars.push({
        deviceId: 'dev-friend-sora',
        displayName: 'Sora',
        friendCode: 'SKY-SORA',
        dateKey: dk,
        monthKey: today.monthKey,
        day: soloFriendDay,
        seed: getStarSeed(`sora-${dk}`),
        threadId: 'sage',
        text: 'Tucked a pressed clover inside my coat pocket.',
        stitchedTime: '14:22',
        sketch: buildSampleSketch(1),
        updatedAt: now - 9000_000,
        isDevSample: true,
      });
    }

    starMap[today.monthKey] = curFriendStars;

    const prevMonthKey = shiftMonthKey(today.monthKey, -1);
    const prevFriendStars = stripDev(starMap[prevMonthKey]);
    const prevDk = buildSampleDateKey(prevMonthKey, 8);
    prevFriendStars.push({
      deviceId: 'dev-friend-mina',
      displayName: 'Mina',
      friendCode: 'SKY-MINA',
      dateKey: prevDk,
      monthKey: prevMonthKey,
      day: 8,
      seed: getStarSeed(`mina-${prevDk}`),
      threadId: 'gold',
      text: 'Caught the first chilly breeze with warm roasted chestnuts.',
      stitchedTime: '18:55',
      sketch: buildSampleSketch(0),
      updatedAt: now - 86_400_000 * 18,
      isDevSample: true,
    });
    starMap[prevMonthKey] = prevFriendStars;

    await db.settings.put({
      key: 'friendStarsByMonth',
      value: starMap,
    });
  });
}

/**
 * Removes only entries, media, month themes, and cached friend stars flagged
 * with `isDevSample === true`, leaving all real user data untouched.
 */
export async function clearTestSky() {
  await db.transaction('rw', db.entries, db.media, db.months, db.settings, async () => {
    const allEntries = await db.entries.toArray();
    const sampleKeys = allEntries
      .filter((entry) => entry.isDevSample === true)
      .map((entry) => entry.dateKey);

    if (sampleKeys.length > 0) {
      await db.entries.bulkDelete(sampleKeys);
      for (const dateKey of sampleKeys) {
        await db.media.where('entryDateKey').equals(dateKey).delete();
      }
    }

    const allMonths = await db.months.toArray();
    const sampleMonthKeys = allMonths
      .filter((m) => m.isDevSample === true)
      .map((m) => m.monthKey);
    if (sampleMonthKeys.length > 0) {
      await db.months.bulkDelete(sampleMonthKeys);
    }

    const starsRecord = await db.settings.get('friendStarsByMonth');
    if (starsRecord?.value && typeof starsRecord.value === 'object') {
      const cleaned = {};
      for (const [mk, list] of Object.entries(starsRecord.value)) {
        const kept = Array.isArray(list)
          ? list.filter((item) => item?.isDevSample !== true)
          : [];
        if (kept.length > 0) {
          cleaned[mk] = kept;
        }
      }
      await db.settings.put({
        key: 'friendStarsByMonth',
        value: cleaned,
      });
    }
  });
}

/**
 * Returns true if any dev sample entries currently exist in Dexie.
 */
export async function hasDevSampleEntries() {
  const allEntries = await db.entries.toArray();
  return allEntries.some((entry) => entry.isDevSample === true);
}
