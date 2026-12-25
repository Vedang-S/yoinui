import Dexie from 'dexie';
import {
  assertCanWriteDate,
  normalizeMediaAttachments,
  validateEntryPayload,
} from '../lib/entryValidation.js';
import { getLocalTimeString } from '../lib/keepsakeDate.js';
import {
  DEFAULT_AMBIENCE_ID,
  normalizeAmbienceId,
} from '../lib/nightHushAudio.js';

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

db.version(3).stores({
  months: 'monthKey, themeId',
  settings: 'key',
  entries: 'dateKey, monthKey, createdAt',
  media: 'id, entryDateKey, type, createdAt',
  drafts: 'dateKey',
  customThemes: 'id, updatedAt',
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

const DEFAULT_SOUND_VOLUME = 0.55;

function normalizeSoundVolume(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_SOUND_VOLUME;
  }
  return Math.max(0.1, Math.min(1, Number(value.toFixed(2))));
}

/**
 * Reads persisted ambient soundscape and button sound settings from Dexie.
 *
 * @returns {Promise<{ enabled: boolean, volume: number, sfxEnabled: boolean, ambience: string }>}
 */
export async function getSoundSettings() {
  const record = await db.settings.get('nightHush');
  const raw = record?.value;
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      volume: DEFAULT_SOUND_VOLUME,
      sfxEnabled: true,
      ambience: DEFAULT_AMBIENCE_ID,
    };
  }
  return {
    enabled: Boolean(raw.enabled),
    volume: normalizeSoundVolume(raw.volume),
    sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : true,
    ambience: normalizeAmbienceId(raw.ambience),
  };
}

/**
 * Persists ambient soundscape and button sound settings in Dexie `settings`.
 *
 * @param {{ enabled?: boolean, volume?: number, sfxEnabled?: boolean, ambience?: string }} settings
 */
export async function saveSoundSettings({ enabled, volume, sfxEnabled, ambience }) {
  const existing = (await db.settings.get('nightHush'))?.value ?? {};
  await db.settings.put({
    key: 'nightHush',
    value: {
      enabled: typeof enabled === 'boolean' ? enabled : Boolean(existing.enabled),
      volume: normalizeSoundVolume(
        typeof volume === 'number' ? volume : existing.volume,
      ),
      sfxEnabled:
        typeof sfxEnabled === 'boolean'
          ? sfxEnabled
          : typeof existing.sfxEnabled === 'boolean'
            ? existing.sfxEnabled
            : true,
      ambience: normalizeAmbienceId(
        typeof ambience === 'string' ? ambience : existing.ambience,
      ),
    },
  });
}

/**
 * Checks whether the one-time month-swipe hint has been dismissed.
 *
 * @returns {Promise<boolean>}
 */
export async function getSwipeHintDismissed() {
  const record = await db.settings.get('swipeHintDismissed');
  return Boolean(record?.value);
}

/**
 * Persists dismissal of the one-time month-swipe hint.
 */
export async function saveSwipeHintDismissed() {
  await db.settings.put({
    key: 'swipeHintDismissed',
    value: true,
  });
}

/**
 * Checks whether the one-time install hint banner has been dismissed.
 *
 * @returns {Promise<boolean>}
 */
export async function getInstallHintDismissed() {
  const record = await db.settings.get('installHintDismissed');
  return Boolean(record?.value);
}

/**
 * Persists dismissal of the one-time install hint banner.
 */
export async function saveInstallHintDismissed() {
  await db.settings.put({
    key: 'installHintDismissed',
    value: true,
  });
}

/**
 * Checks whether the one-time first-run quick walkthrough has been seen.
 *
 * @returns {Promise<boolean>}
 */
export async function getWalkthroughSeen() {
  const record = await db.settings.get('walkthroughSeen');
  return Boolean(record?.value);
}

/**
 * Persists dismissal/completion of the one-time first-run quick walkthrough.
 */
export async function saveWalkthroughSeen() {
  await db.settings.put({
    key: 'walkthroughSeen',
    value: true,
  });
}

/**
 * Checks whether the one-time "tap star to keep close" tip has been shown.
 *
 * @returns {Promise<boolean>}
 */
export async function getKeepCloseHintSeen() {
  const record = await db.settings.get('keepCloseHintSeen');
  return Boolean(record?.value);
}

/**
 * Persists that the one-time "tap star to keep close" tip has been seen.
 */
export async function saveKeepCloseHintSeen() {
  await db.settings.put({
    key: 'keepCloseHintSeen',
    value: true,
  });
}

/**
 * Reads friends display preferences for the monthly sky calendar.
 *
 * @returns {Promise<{ showOnCalendar: boolean }>}
 */
export async function getFriendsDisplaySettings() {
  const record = await db.settings.get('friendsDisplay');
  const raw = record?.value;
  return {
    showOnCalendar:
      typeof raw?.showOnCalendar === 'boolean' ? raw.showOnCalendar : true,
  };
}

/**
 * Persists whether friends' stars are displayed on the monthly sky calendar.
 *
 * @param {{ showOnCalendar: boolean }} settings
 */
export async function saveFriendsDisplaySettings({ showOnCalendar }) {
  await db.settings.put({
    key: 'friendsDisplay',
    value: {
      showOnCalendar: Boolean(showOnCalendar),
    },
  });
}

/**
 * Reads the locally stored friend device identity (ECDSA P-256 keypair,
 * display name, and registered friend code), or null if unset.
 */
export async function getFriendIdentity() {
  const record = await db.settings.get('friendIdentity');
  return record?.value && typeof record.value === 'object' ? record.value : null;
}

/**
 * Persists the local friend device identity in Dexie `settings` (included
 * automatically in encrypted `.yoinui` backups).
 */
export async function saveFriendIdentity(identity) {
  await db.settings.put({
    key: 'friendIdentity',
    value: identity,
  });
}

/**
 * Reads the cached list of paired friends for offline viewing.
 */
export async function getCachedFriends() {
  const record = await db.settings.get('friendsCache');
  return Array.isArray(record?.value) ? record.value : [];
}

/**
 * Persists the latest paired friends list locally.
 */
export async function saveCachedFriends(friends) {
  await db.settings.put({
    key: 'friendsCache',
    value: Array.isArray(friends) ? friends : [],
  });
}

/**
 * Reads cached shared friend stars for a given month ('YYYY-MM').
 */
export async function getCachedFriendStarsForMonth(monthKey) {
  const record = await db.settings.get('friendStarsByMonth');
  const map = record?.value;
  if (!map || typeof map !== 'object') return [];
  return Array.isArray(map[monthKey]) ? map[monthKey] : [];
}

/**
 * Persists the timestamp (ms) of the last completed encrypted backup.
 *
 * @param {number} [timestamp]
 */
export async function saveLastBackupAt(timestamp = Date.now()) {
  await db.settings.put({
    key: 'lastBackupAt',
    value: Number(timestamp),
  });
}

/**
 * Reads the timestamp (ms) of the last completed encrypted backup, or null.
 *
 * @returns {Promise<number | null>}
 */
export async function getLastBackupAt() {
  const record = await db.settings.get('lastBackupAt');
  return typeof record?.value === 'number' && Number.isFinite(record.value)
    ? record.value
    : null;
}

/**
 * Reads the single star currently marked "kept close" for a given month, or null.
 *
 * @param {string} monthKey
 * @returns {Promise<object | null>}
 */
export async function getMonthFavouriteStar(monthKey) {
  if (!monthKey) return null;
  const monthRows = await db.entries.where('monthKey').equals(monthKey).toArray();
  return monthRows.find((row) => Boolean(row.favourite)) ?? null;
}

/**
 * Toggles a saved star as its month's single "kept close" favourite star.
 * Clears any previous favourite in the same month inside one transaction.
 *
 * @param {string} monthKey
 * @param {string} dateKey
 * @returns {Promise<{ favourite: boolean }>}
 */
export async function toggleMonthFavouriteStar(monthKey, dateKey) {
  return db.transaction('rw', db.entries, async () => {
    const target = await db.entries.get(dateKey);
    if (!target) return { favourite: false };

    const nextFavourite = !target.favourite;
    const monthRows = await db.entries.where('monthKey').equals(monthKey).toArray();

    for (const row of monthRows) {
      if (row.dateKey === dateKey) {
        await db.entries.put({ ...row, favourite: nextFavourite });
      } else if (nextFavourite && row.favourite) {
        await db.entries.put({ ...row, favourite: false });
      }
    }

    return { favourite: nextFavourite };
  });
}

/**
 * Unties the ribbon on a sealed entry so its text and media open immediately.
 *
 * @param {string} dateKey
 */
export async function unsealEntry(dateKey) {
  const existing = await db.entries.get(dateKey);
  if (!existing) return null;
  const updated = { ...existing, sealedUntil: null };
  await db.entries.put(updated);
  return updated;
}

/**
 * Loads a lightweight snapshot for the personal Keepsake Drawer without
 * retaining binary media blobs in memory.
 */
export async function getKeepsakeDrawerSnapshot() {
  return db.transaction(
    'r',
    db.entries,
    db.months,
    db.media,
    db.settings,
    async () => {
      const [entries, months, backupRecord] = await Promise.all([
        db.entries.toArray(),
        db.months.toArray(),
        db.settings.get('lastBackupAt'),
      ]);

      const mediaSummaryByDate = {};
      await db.media.each((item) => {
        const key = item?.entryDateKey;
        if (!key) return;
        if (!mediaSummaryByDate[key]) {
          mediaSummaryByDate[key] = {
            hasPhoto: false,
            hasVideo: false,
            hasVoice: false,
            hasSketch: false,
          };
        }
        if (item.type === 'photo') mediaSummaryByDate[key].hasPhoto = true;
        else if (item.type === 'video') mediaSummaryByDate[key].hasVideo = true;
        else if (item.type === 'voice') mediaSummaryByDate[key].hasVoice = true;
        else if (item.type === 'sketch') mediaSummaryByDate[key].hasSketch = true;
      });

      const lastBackupAt =
        typeof backupRecord?.value === 'number' &&
        Number.isFinite(backupRecord.value)
          ? backupRecord.value
          : null;

      return { entries, months, mediaSummaryByDate, lastBackupAt };
    },
  );
}

/**
 * Saves shared friend stars for a given month ('YYYY-MM') in local cache.
 */
export async function saveCachedFriendStarsForMonth(monthKey, stars) {
  const record = await db.settings.get('friendStarsByMonth');
  const existing =
    record?.value && typeof record.value === 'object' ? { ...record.value } : {};
  existing[monthKey] = Array.isArray(stars) ? stars : [];
  await db.settings.put({
    key: 'friendStarsByMonth',
    value: existing,
  });
}

/**
 * Reads the user's optional global background animation override, or null when
 * using each cloth's own default motion.
 *
 * @returns {Promise<string | null>}
 */
export async function getAmbientMotionOverride() {
  const record = await db.settings.get('ambientMotionOverride');
  return typeof record?.value === 'string' && record.value.trim()
    ? record.value.trim()
    : null;
}

/**
 * Persists the user's optional global background animation override (empty
 * string clears the override back to each cloth's default).
 *
 * @param {string | null} motionId
 */
export async function saveAmbientMotionOverride(motionId) {
  await db.settings.put({
    key: 'ambientMotionOverride',
    value: typeof motionId === 'string' ? motionId.trim() : '',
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
  sharedWithFriends,
  sealedUntil,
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
      const stitchedTime = existing?.stitchedTime ?? getLocalTimeString(now);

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
        stitchedTime,
        sharedWithFriends:
          typeof sharedWithFriends === 'boolean'
            ? sharedWithFriends
            : Boolean(existing?.sharedWithFriends),
        sealedUntil:
          typeof sealedUntil === 'string' && sealedUntil.trim()
            ? sealedUntil.trim()
            : sealedUntil === null
              ? null
              : (existing?.sealedUntil ?? null),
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
 * Lists all user-created custom themes stored on this device.
 */
export async function listCustomThemes() {
  return db.customThemes.orderBy('updatedAt').reverse().toArray();
}

/**
 * Saves or updates a custom theme object in IndexedDB.
 *
 * @param {object} themeObj
 */
export async function saveCustomTheme(themeObj) {
  if (!themeObj || typeof themeObj.id !== 'string' || !themeObj.id.trim()) {
    throw new Error('Custom theme requires a valid ID.');
  }
  const now = Date.now();
  const existing = await db.customThemes.get(themeObj.id);
  const record = {
    ...themeObj,
    isCustom: true,
    createdAt: existing?.createdAt ?? themeObj.createdAt ?? now,
    updatedAt: now,
  };
  await db.customThemes.put(record);
  return record;
}

/**
 * Deletes a user-created custom theme by ID.
 *
 * @param {string} themeId
 */
export async function deleteCustomTheme(themeId) {
  await db.customThemes.delete(themeId);
}

/**
 * Reads all persisted keepsake stores (`months`, `settings`, `entries`, `media`,
 * `customThemes`) in one consistent snapshot for backup or export.
 */
export async function exportAllKeepsakeData() {
  return db.transaction(
    'r',
    db.months,
    db.settings,
    db.entries,
    db.media,
    db.customThemes,
    async () => {
      const [months, settings, entries, media, customThemes] = await Promise.all([
        db.months.toArray(),
        db.settings.toArray(),
        db.entries.toArray(),
        db.media.toArray(),
        db.customThemes.toArray(),
      ]);
      return { months, settings, entries, media, customThemes };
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
  const customThemes = Array.isArray(archive?.customThemes) ? archive.customThemes : [];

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
    db.customThemes,
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.months.clear(),
          db.settings.clear(),
          db.entries.clear(),
          db.media.clear(),
          db.drafts.clear(),
          db.customThemes.clear(),
        ]);

        if (months.length > 0) await db.months.bulkPut(months);
        if (settings.length > 0) await db.settings.bulkPut(settings);
        if (entries.length > 0) await db.entries.bulkPut(entries);
        if (media.length > 0) await db.media.bulkPut(media);
        if (customThemes.length > 0) await db.customThemes.bulkPut(customThemes);

        return {
          mode: 'replace',
          entriesAdded: entries.length,
          entriesUpdated: 0,
          entriesSkipped: 0,
          mediaRestored: media.length,
          monthsRestored: months.length,
        };
      }

      for (const themeRecord of customThemes) {
        if (!themeRecord?.id) continue;
        const existing = await db.customThemes.get(themeRecord.id);
        if (
          !existing ||
          (themeRecord.updatedAt ?? 0) > (existing.updatedAt ?? 0)
        ) {
          await db.customThemes.put(themeRecord);
        }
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
