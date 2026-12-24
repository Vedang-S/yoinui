import {
  formatDateKeyParts,
  formatStitchTime,
  getMonthMetadata,
} from './keepsakeDate.js';

function formatDuration(durationSec) {
  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec < 0) {
    return null;
  }
  const rounded = Math.round(durationSec);
  const mins = Math.floor(rounded / 60);
  const secs = String(rounded % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatAttachmentLine(item) {
  if (!item || typeof item !== 'object') return null;
  if (item.type === 'photo') {
    return '*[Photo attached]*';
  }
  if (item.type === 'voice') {
    const dur = formatDuration(item.meta?.durationSec);
    return dur ? `*[Voice note · ${dur}]*` : '*[Voice note attached]*';
  }
  if (item.type === 'sketch') {
    const hasStrokes =
      Array.isArray(item.meta?.strokes) && item.meta.strokes.length > 0;
    const hasStickers =
      Array.isArray(item.meta?.stickers) && item.meta.stickers.length > 0;
    if (hasStrokes && hasStickers) return '*[Hand-drawn sketch & stickers]*';
    if (hasStrokes) return '*[Hand-drawn sketch]*';
    if (hasStickers) return '*[Stickers attached]*';
    return '*[Sketch attached]*';
  }
  return `*[Attachment: ${item.type || 'media'}]*`;
}

/**
 * Formats all saved keepsake stars into a calm, readable chronological Markdown
 * document grouped by month.
 */
export function formatKeepsakeMarkdown({
  entries = [],
  media = [],
  months = [],
  exportedAt = new Date().toISOString(),
}) {
  const exportDay = exportedAt.slice(0, 10);
  const lines = ['# Yoinui keepsake', '', `Saved from this device on ${exportDay}.`];

  if (!Array.isArray(entries) || entries.length === 0) {
    lines.push('', 'Open sky — nothing stitched yet.');
    return `${lines.join('\n')}\n`;
  }

  const monthThemeMap = new Map(months.map((m) => [m.monthKey, m.themeId]));
  const mediaByDate = new Map();
  for (const item of media) {
    if (!item?.entryDateKey) continue;
    if (!mediaByDate.has(item.entryDateKey)) {
      mediaByDate.set(item.entryDateKey, []);
    }
    mediaByDate.get(item.entryDateKey).push(item);
  }

  const sorted = [...entries].sort((a, b) =>
    a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0,
  );

  let currentMonth = null;
  for (const entry of sorted) {
    if (entry.monthKey !== currentMonth) {
      currentMonth = entry.monthKey;
      const monthHeading = getMonthMetadata(currentMonth).displayMonth;
      const themeId = monthThemeMap.get(currentMonth);
      lines.push('', `## ${monthHeading}`);
      if (themeId) {
        lines.push(`*Theme: ${themeId}*`);
      }
    }

    const dayHeading = formatDateKeyParts(entry.dateKey).displayDate;
    lines.push('', `### ${dayHeading}`);

    const timeLabel = formatStitchTime(entry.stitchedTime, entry.createdAt);
    if (timeLabel) {
      lines.push(`*Stitched at ${timeLabel}*`);
    }

    if (typeof entry.text === 'string' && entry.text.trim()) {
      lines.push('', entry.text.trim());
    }

    const dayMedia = mediaByDate.get(entry.dateKey) ?? [];
    const attachmentNotes = dayMedia.map(formatAttachmentLine).filter(Boolean);
    if (attachmentNotes.length > 0) {
      lines.push('', attachmentNotes.join('  \n'));
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Formats non-sensitive plain-text keepsake JSON with attachment metadata
 * (without binary Blobs) for inspection or archiving alongside an encrypted backup.
 */
export function formatKeepsakePlainJson({
  entries = [],
  media = [],
  months = [],
  settings = [],
  exportedAt = new Date().toISOString(),
}) {
  const sortedEntries = [...entries].sort((a, b) =>
    a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0,
  );

  const attachments = media.map((item) => ({
    id: item.id,
    entryDateKey: item.entryDateKey,
    type: item.type,
    mimeType: item.mimeType || 'application/octet-stream',
    sizeBytes: typeof item.blob?.size === 'number' ? item.blob.size : null,
    meta: item.meta && typeof item.meta === 'object' ? { ...item.meta } : {},
    createdAt: item.createdAt ?? null,
  }));

  return JSON.stringify(
    {
      schemaVersion: 1,
      app: 'yoinui',
      encrypted: false,
      exportedAt,
      months: months.map((m) => ({ ...m })),
      settings: settings.map((s) => ({ ...s })),
      entries: sortedEntries.map((e) => ({ ...e })),
      attachments,
    },
    null,
    2,
  );
}

/**
 * Builds a clean date-stamped filename such as `yoinui-backup-2026-12-14.yoinui`.
 */
export function buildBackupFilename(prefix, extension, date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${prefix}-${y}-${m}-${d}.${extension}`;
}

/**
 * Formats lightweight keepsake counts for UI headers and summaries.
 *
 * @param {{ entryCount?: number, mediaCount?: number }} counts
 * @returns {string}
 */
export function formatCountsSentence({ entryCount = 0, mediaCount = 0 }) {
  if (!entryCount) {
    return 'Open sky — nothing stitched yet.';
  }
  const starWord = entryCount === 1 ? 'star' : 'stars';
  if (!mediaCount) {
    return `${entryCount} stitched ${starWord} on this device`;
  }
  const mediaWord = mediaCount === 1 ? 'attachment' : 'attachments';
  return `${entryCount} stitched ${starWord} · ${mediaCount} ${mediaWord} on this device`;
}

/**
 * Triggers a client-side file download in the browser from string or Blob content.
 */
export function triggerFileDownload(content, filename, mimeType = 'application/octet-stream') {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('File downloads require a browser environment.');
  }

  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
