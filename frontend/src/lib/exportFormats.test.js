import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBackupFilename,
  formatKeepsakeMarkdown,
  formatKeepsakePlainJson,
} from './exportFormats.js';

test('formatKeepsakeMarkdown handles an empty sky gently', () => {
  const md = formatKeepsakeMarkdown({
    entries: [],
    media: [],
    months: [],
    exportedAt: '2026-12-14T03:50:00.000Z',
  });

  assert.match(md, /# Yoinui keepsake/);
  assert.match(md, /2026-12-14/);
  assert.match(md, /Open sky — nothing stitched yet\./);
});

test('formatKeepsakeMarkdown groups chronologically by month and formats photo, voice, and video attachments', () => {
  const md = formatKeepsakeMarkdown({
    exportedAt: '2026-12-14T03:50:00.000Z',
    months: [{ monthKey: '2026-11', themeId: 'indigo-linen' }],
    entries: [
      {
        dateKey: '2026-12-02',
        monthKey: '2026-12',
        day: 2,
        text: 'Cold air, bright stars.',
      },
      {
        dateKey: '2026-11-05',
        monthKey: '2026-11',
        day: 5,
        stitchedTime: '21:14',
        text: 'Cooked soup from the fridge.',
      },
    ],
    media: [
      { id: '1', entryDateKey: '2026-11-05', type: 'photo', meta: {} },
      { id: '2', entryDateKey: '2026-11-05', type: 'voice', meta: { durationSec: 65 } },
      { id: '3', entryDateKey: '2026-12-02', type: 'video', meta: { durationSec: 4 } },
    ],
  });

  const novIdx = md.indexOf('November 2026');
  const decIdx = md.indexOf('December 2026');
  assert.ok(novIdx !== -1 && decIdx !== -1 && novIdx < decIdx);
  assert.match(md, /\*Stitched at .*\d+:\d{2}.*\*/);
  assert.equal((md.match(/\*Stitched at /g) || []).length, 1);
  assert.match(md, /\*\[Photo attached\]\*/);
  assert.match(md, /\*\[Voice note · 1:05\]\*/);
  assert.match(md, /\*\[Attachment: video\]\*/);
});

test('formatKeepsakePlainJson marks encrypted false and includes attachment metadata without raw blobs', () => {
  const raw = formatKeepsakePlainJson({
    exportedAt: '2026-12-14T03:50:00.000Z',
    months: [{ monthKey: '2026-12', themeId: 'indigo-linen' }],
    settings: [{ key: 'favouriteThemeId', value: 'indigo-linen' }],
    entries: [{ dateKey: '2026-12-14', monthKey: '2026-12', day: 14, text: 'Tea' }],
    media: [
      {
        id: 'm1',
        entryDateKey: '2026-12-14',
        type: 'photo',
        mimeType: 'image/jpeg',
        blob: new Blob([new Uint8Array(12)]),
        meta: { align: 'left' },
        createdAt: 1000,
      },
    ],
  });

  const parsed = JSON.parse(raw);
  assert.equal(parsed.encrypted, false);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.attachments.length, 1);
  assert.equal(parsed.attachments[0].sizeBytes, 12);
  assert.equal('blob' in parsed.attachments[0], false);
  assert.equal(buildBackupFilename('yoinui-backup', 'yoinui', new Date(2026, 11, 14)), 'yoinui-backup-2026-12-14.yoinui');
});
