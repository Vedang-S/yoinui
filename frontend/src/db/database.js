import Dexie from 'dexie';
import {
  assertCanWriteDate,
  normalizeMediaAttachments,
  validateEntryPayload,
} from '../lib/entryValidation.js';

export const db = new Dexie('yoinui');

db.version(1).stores({
  months: 'monthKey, themeId',
  settings: 'key',
});

db.version(2).stores({
  months: 'monthKey, themeId',
  settings: 'key',
  entries: 'dateKey, monthKey, createdAt',
  media: 'id, entryDateKey, type, createdAt',
  drafts: 'dateKey',
});

const DRAFT_SYNC_PREFIX = 'yoinui:draft:';

/**
 * Reads the stored theme ID for a given month ('YYYY-MM'), or null if unset.
 *
 * @param {string} monthKey
 * @returns {Promise<string | null>}
 */
export async function getMonthThemeId(monthKey) {
  const record = await db.months.get(monthKey);
  return record?.themeId ?? null;
}

/**
 * Reads the user's favourite theme ID, or null if unset.
 *
 * @returns {Promise<string | null>}
 */
export async function getFavouriteThemeId() {
  const record = await db.settings.get('favouriteThemeId');
  return typeof record?.value === 'string' ? record.value : null;
}

/**
 * Persists a month's theme ID without copying theme style objects.
 *
 * @param {string} monthKey
 * @param {string} themeId
 */
export async function saveMonthThemeId(monthKey, themeId) {
  const now = Date.now();
  const existing = await db.months.get(monthKey);
  await db.months.put({
    monthKey,
    themeId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
}

/**
 * Persists the user's favourite theme ID.
 *
 * @param {string} themeId
 */
export async function saveFavouriteThemeId(themeId) {
  await db.settings.put({
    key: 'favouriteThemeId',
    value: themeId,
  });
}

/**
 * Returns lightweight entry metadata for a month (without loading media blobs).
 *
 * @param {string} monthKey
 */
export async function getMonthEntries(monthKey) {
  return db.entries.where('monthKey').equals(monthKey).sortBy('day');
}

/**
 * Reads a single day's entry along with its ordered media records.
 *
 * @param {string} dateKey
 * @returns {Promise<{ entry: object, media: Array<object> } | null>}
 */
export async function getEntryWithMedia(dateKey) {
  const entry = await db.entries.get(dateKey);
  if (!entry) return null;

  const mediaRows = await db.media.where('entryDateKey').equals(dateKey).toArray();
  const byId = new Map(mediaRows.map((row) => [row.id, row]));

  const orderedMedia = Array.isArray(entry.mediaIds)
    ? entry.mediaIds.map((id) => byId.get(id)).filter(Boolean)
    : mediaRows;

  return { entry, media: orderedMedia };
}

/**
 * Saves or edits today's star atomically in IndexedDB, locking the month's
 * theme ID on the first entry and clearing any saved draft for today.
 */
export async function saveTodayEntry({
  dateKey,
  monthKey,
  day,
  seed,
  text,
  attachments,
  threadId,
  themeId,
  now = new Date(),
}) {
  const validated = validateEntryPayload({
    dateKey,
    text,
    attachments,
    threadId,
    now,
  });
  const timestamp = now.getTime();

  const result = await db.transaction(
    'rw',
    db.entries,
    db.media,
    db.months,
    db.drafts,
    async () => {
      const existing = await db.entries.get(dateKey);
      const isNew = !existing;
      const entrySeed = existing?.seed ?? seed;
      const createdAt = existing?.createdAt ?? timestamp;

      const mediaRecords = validated.attachments.map((item) => ({
        id: item.id,
        entryDateKey: dateKey,
        type: item.type,
        blob: item.blob,
        mimeType: item.mimeType,
        meta: item.meta,
        createdAt: item.createdAt ?? timestamp,
      }));

      const existingMedia = await db.media.where('entryDateKey').equals(dateKey).toArray();
      const nextIds = new Set(mediaRecords.map((m) => m.id));
      const idsToDelete = existingMedia
        .filter((row) => !nextIds.has(row.id))
        .map((row) => row.id);

      if (idsToDelete.length > 0) {
        await db.media.bulkDelete(idsToDelete);
      }
      if (mediaRecords.length > 0) {
        await db.media.bulkPut(mediaRecords);
      }

      const entryRecord = {
        dateKey,
        monthKey,
        day,
        seed: entrySeed,
        threadId: validated.threadId ?? existing?.threadId ?? null,
        text: validated.text,
        mediaIds: mediaRecords.map((m) => m.id),
        createdAt,
        updatedAt: timestamp,
      };

      await db.entries.put(entryRecord);

      if (themeId) {
        const existingMonth = await db.months.get(monthKey);
        if (!existingMonth) {
          await db.months.put({
            monthKey,
            themeId,
            createdAt: timestamp,
            updatedAt: timestamp,
          });
        }
      }

      await db.drafts.delete(dateKey);

      return { entry: entryRecord, media: mediaRecords, isNew };
    },
  );

  clearTextDraftSync(dateKey);
  return result;
}

/**
 * Un-stitches (clears) today's entry and all attached media back to an empty
 * star. Enforces the 4am today-only write rule so past days stay read-only.
 *
 * @param {string} dateKey
 * @param {Date} [now]
 */
export async function clearTodayEntry(dateKey, now = new Date()) {
  assertCanWriteDate(dateKey, now);

  await db.transaction('rw', db.entries, db.media, db.drafts, async () => {
    await db.entries.delete(dateKey);
    await db.media.where('entryDateKey').equals(dateKey).delete();
    await db.drafts.delete(dateKey);
  });

  clearTextDraftSync(dateKey);
}

/**
 * Synchronously mirrors draft text to localStorage on every keystroke so
 * immediate tab close or refresh never loses words.
 *
 * @param {string} dateKey
 * @param {string} text
 */
export function saveTextDraftSync(dateKey, text) {
  if (typeof localStorage === 'undefined') return;
  try {
    const key = `${DRAFT_SYNC_PREFIX}${dateKey}`;
    if (text && text.length > 0) {
      localStorage.setItem(key, JSON.stringify({ text, updatedAt: Date.now() }));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore quota or private-browsing storage errors; IndexedDB draft still runs
  }
}

function readTextDraftSync(dateKey) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${DRAFT_SYNC_PREFIX}${dateKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.text === 'string'
      ? { text: parsed.text, updatedAt: parsed.updatedAt ?? 0 }
      : null;
  } catch {
    return null;
  }
}

function clearTextDraftSync(dateKey) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`${DRAFT_SYNC_PREFIX}${dateKey}`);
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Saves the current draft (text + binary attachments) to IndexedDB and syncs
 * text synchronously.
 */
export async function saveDraft(dateKey, { text, attachments, threadId }) {
  const safeText = typeof text === 'string' ? text : '';
  const safeAttachments = normalizeMediaAttachments(attachments);
  const safeThreadId =
    typeof threadId === 'string' && threadId.trim() ? threadId.trim() : null;

  saveTextDraftSync(dateKey, safeText);

  if (!safeText.trim() && safeAttachments.length === 0 && !safeThreadId) {
    await db.drafts.delete(dateKey);
    return;
  }

  await db.drafts.put({
    dateKey,
    text: safeText,
    attachments: safeAttachments,
    threadId: safeThreadId,
    updatedAt: Date.now(),
  });
}

/**
 * Loads any saved draft for `dateKey`, preferring whichever copy (IndexedDB or
 * synchronous localStorage text mirror) is newer.
 */
export async function loadDraft(dateKey) {
  const [idbDraft, syncText] = await Promise.all([
    db.drafts.get(dateKey),
    Promise.resolve(readTextDraftSync(dateKey)),
  ]);

  if (!idbDraft && !syncText) return null;

  const useSyncText =
    syncText && (!idbDraft || syncText.updatedAt > (idbDraft.updatedAt ?? 0));

  return {
    dateKey,
    text: useSyncText ? syncText.text : (idbDraft?.text ?? ''),
    attachments: normalizeMediaAttachments(idbDraft?.attachments),
    threadId: idbDraft?.threadId ?? null,
    updatedAt: Math.max(idbDraft?.updatedAt ?? 0, syncText?.updatedAt ?? 0),
  };
}

/**
 * Clears both IndexedDB and synchronous localStorage drafts for `dateKey`.
 */
export async function clearDraft(dateKey) {
  clearTextDraftSync(dateKey);
  await db.drafts.delete(dateKey);
}

/**
 * Returns lightweight keepsake counts from IndexedDB for UI summaries.
 *
 * @returns {Promise<{ entryCount: number, mediaCount: number, monthCount: number }>}
 */
export async function getKeepsakeSummary() {
  const [entryCount, mediaCount, monthCount] = await Promise.all([
    db.entries.count(),
    db.media.count(),
    db.months.count(),
  ]);
  return { entryCount, mediaCount, monthCount };
}

/**
 * Reads all persisted keepsake stores (`months`, `settings`, `entries`, `media`)
 * in one consistent snapshot for backup or export.
 */
export async function exportAllKeepsakeData() {
  return db.transaction(
    'r',
    db.months,
    db.settings,
    db.entries,
    db.media,
    async () => {
      const [months, settings, entries, media] = await Promise.all([
        db.months.toArray(),
        db.settings.toArray(),
        db.entries.toArray(),
        db.media.toArray(),
      ]);
      return { months, settings, entries, media };
    },
  );
}

function clearAllTextDraftsSync() {
  if (typeof localStorage === 'undefined') return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(DRAFT_SYNC_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Atomically restores a validated keepsake archive into IndexedDB using either
 * `'merge'` (keeps newer local entries) or `'replace'` (overwrites all local data).
 *
 * @param {{ months?: Array<object>, settings?: Array<object>, entries?: Array<object>, media?: Array<object> }} archive
 * @param {{ mode?: 'merge' | 'replace' }} [options]
 */
export async function restoreKeepsakeData(archive, { mode = 'merge' } = {}) {
  const months = Array.isArray(archive?.months) ? archive.months : [];
  const settings = Array.isArray(archive?.settings) ? archive.settings : [];
  const entries = Array.isArray(archive?.entries) ? archive.entries : [];
  const media = Array.isArray(archive?.media) ? archive.media : [];

  if (mode !== 'merge' && mode !== 'replace') {
    throw new Error(`Unsupported restore mode: ${mode}`);
  }

  const result = await db.transaction(
    'rw',
    db.months,
    db.settings,
    db.entries,
    db.media,
    db.drafts,
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.months.clear(),
          db.settings.clear(),
          db.entries.clear(),
          db.media.clear(),
          db.drafts.clear(),
        ]);

        if (months.length > 0) await db.months.bulkPut(months);
        if (settings.length > 0) await db.settings.bulkPut(settings);
        if (entries.length > 0) await db.entries.bulkPut(entries);
        if (media.length > 0) await db.media.bulkPut(media);

        return {
          mode: 'replace',
          entriesAdded: entries.length,
          entriesUpdated: 0,
          entriesSkipped: 0,
          mediaRestored: media.length,
          monthsRestored: months.length,
        };
      }

      let monthsRestored = 0;
      for (const monthRecord of months) {
        const existing = await db.months.get(monthRecord.monthKey);
        if (
          !existing ||
          (monthRecord.updatedAt ?? 0) > (existing.updatedAt ?? 0)
        ) {
          await db.months.put(monthRecord);
          monthsRestored += 1;
        }
      }

      for (const settingRecord of settings) {
        const existing = await db.settings.get(settingRecord.key);
        if (!existing) {
          await db.settings.put(settingRecord);
        }
      }

      const mediaByDate = new Map();
      for (const item of media) {
        if (!item?.entryDateKey) continue;
        if (!mediaByDate.has(item.entryDateKey)) {
          mediaByDate.set(item.entryDateKey, []);
        }
        mediaByDate.get(item.entryDateKey).push(item);
      }

      let entriesAdded = 0;
      let entriesUpdated = 0;
      let entriesSkipped = 0;
      let mediaRestored = 0;

      for (const entry of entries) {
        const existing = await db.entries.get(entry.dateKey);
        const dayMedia = mediaByDate.get(entry.dateKey) ?? [];

        if (!existing) {
          if (dayMedia.length > 0) {
            await db.media.bulkPut(dayMedia);
            mediaRestored += dayMedia.length;
          }
          await db.entries.put(entry);
          entriesAdded += 1;
        } else if ((entry.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
          await db.media.where('entryDateKey').equals(entry.dateKey).delete();
          if (dayMedia.length > 0) {
            await db.media.bulkPut(dayMedia);
            mediaRestored += dayMedia.length;
          }
          await db.entries.put(entry);
          entriesUpdated += 1;
        } else {
          entriesSkipped += 1;
        }
      }

      return {
        mode: 'merge',
        entriesAdded,
        entriesUpdated,
        entriesSkipped,
        mediaRestored,
        monthsRestored,
      };
    },
  );

  if (mode === 'replace') {
    clearAllTextDraftsSync();
  }

  return result;
}
