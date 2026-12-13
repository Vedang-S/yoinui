import { canWriteKeepsakeDate } from './keepsakeDate.js';

/**
 * Throws if `dateKey` is not today's writable keepsake date (before 4am grace).
 *
 * @param {string} dateKey
 * @param {Date} [now]
 */
export function assertCanWriteDate(dateKey, now = new Date()) {
  if (!canWriteKeepsakeDate(dateKey, now)) {
    throw new Error('Only today can be stitched. Past days are read-only.');
  }
}

/**
 * Normalizes media attachment items for extensible storage (`photo`, `voice`,
 * or future types such as `video`) without requiring entry schema changes.
 *
 * @param {Array<object> | null | undefined} attachments
 */
export function normalizeMediaAttachments(attachments) {
  if (!Array.isArray(attachments)) return [];

  const normalized = [];
  for (const item of attachments) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id !== 'string' || !item.id.trim()) continue;
    if (typeof item.type !== 'string' || !item.type.trim()) continue;
    if (!item.blob) continue;

    normalized.push({
      id: item.id.trim(),
      type: item.type.trim(),
      blob: item.blob,
      mimeType:
        typeof item.mimeType === 'string' && item.mimeType.trim()
          ? item.mimeType.trim()
          : item.blob.type || 'application/octet-stream',
      meta: item.meta && typeof item.meta === 'object' ? { ...item.meta } : {},
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : undefined,
    });
  }

  return normalized;
}

/**
 * Validates and normalizes an entry save payload before writing to Dexie.
 *
 * @param {object} payload
 */
export function validateEntryPayload({
  dateKey,
  text,
  attachments,
  threadId,
  now = new Date(),
}) {
  assertCanWriteDate(dateKey, now);

  const normalizedText = typeof text === 'string' ? text.trim() : '';
  const normalizedMedia = normalizeMediaAttachments(attachments);
  const normalizedThreadId =
    typeof threadId === 'string' && threadId.trim() ? threadId.trim() : null;

  if (!normalizedText && normalizedMedia.length === 0) {
    throw new Error('Add a line, a photo, or a voice note before stitching.');
  }

  return {
    text: normalizedText,
    attachments: normalizedMedia,
    threadId: normalizedThreadId,
  };
}
