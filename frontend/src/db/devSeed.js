import { getMonthMetadata, shiftMonthKey } from '../lib/keepsakeDate.js';
import { getStarSeed } from '../lib/starField.js';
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

/**
 * Seeds realistic sample entries across the current month (strictly before
 * today) and the previous two months for local UI testing. Never overwrites
 * today's entry or any existing user-written entry.
 */
export async function seedTestSky(today, themeId) {
  const prevMonthKey = shiftMonthKey(today.monthKey, -1);
  const twoMonthsAgoKey = shiftMonthKey(today.monthKey, -2);

  const prevMeta = getMonthMetadata(prevMonthKey);
  const twoAgoMeta = getMonthMetadata(twoMonthsAgoKey);

  const targets = [];

  for (const d of [2, 4, 7, 9, 11]) {
    if (d < today.day) {
      targets.push({ monthKey: today.monthKey, day: d });
    }
  }

  for (const d of [1, 3, 5, 8, 12, 15, 18, 21, 24, 27, 29]) {
    if (d <= prevMeta.daysInMonth) {
      targets.push({ monthKey: prevMonthKey, day: d });
    }
  }

  for (const d of [4, 10, 14, 19, 23, 28]) {
    if (d <= twoAgoMeta.daysInMonth) {
      targets.push({ monthKey: twoMonthsAgoKey, day: d });
    }
  }

  const now = Date.now();

  await db.transaction('rw', db.entries, db.months, async () => {
    const touchedMonths = new Set();

    for (let i = 0; i < targets.length; i += 1) {
      const { monthKey, day } = targets[i];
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
      await db.entries.put({
        dateKey,
        monthKey,
        day,
        seed: getStarSeed(dateKey),
        threadId: SAMPLE_THREADS[i % SAMPLE_THREADS.length],
        text: SAMPLE_LINES[i % SAMPLE_LINES.length],
        mediaIds: [],
        stitchedTime,
        createdAt: timestamp,
        updatedAt: timestamp,
        isDevSample: true,
      });
      touchedMonths.add(monthKey);
    }

    if (themeId) {
      for (const monthKey of touchedMonths) {
        const existingMonth = await db.months.get(monthKey);
        if (!existingMonth) {
          await db.months.put({
            monthKey,
            themeId,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }
  });
}

/**
 * Removes only entries flagged with `isDevSample === true`, leaving all
 * real user entries untouched.
 */
export async function clearTestSky() {
  await db.transaction('rw', db.entries, db.media, async () => {
    const allEntries = await db.entries.toArray();
    const sampleKeys = allEntries
      .filter((entry) => entry.isDevSample === true)
      .map((entry) => entry.dateKey);

    if (sampleKeys.length === 0) return;

    await db.entries.bulkDelete(sampleKeys);
    for (const dateKey of sampleKeys) {
      await db.media.where('entryDateKey').equals(dateKey).delete();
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
