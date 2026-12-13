import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertCanWriteDate,
  normalizeMediaAttachments,
  validateEntryPayload,
} from './entryValidation.js';

const mockBlob = new Blob(['test'], { type: 'text/plain' });

test('assertCanWriteDate rejects past and future keepsake dates', () => {
  const now = new Date(2026, 11, 14, 1, 30, 0); // Keepsake day is 2026-12-13
  assert.doesNotThrow(() => assertCanWriteDate('2026-12-13', now));
  assert.throws(
    () => assertCanWriteDate('2026-12-12', now),
    /Past days are read-only/,
  );
  assert.throws(
    () => assertCanWriteDate('2026-12-14', now),
    /Past days are read-only/,
  );

  // Explicit 4am rollover boundary check for clearing/editing
  const beforeFour = new Date(2026, 11, 14, 3, 59, 0);
  const atFour = new Date(2026, 11, 14, 4, 0, 0);
  assert.doesNotThrow(() => assertCanWriteDate('2026-12-13', beforeFour));
  assert.throws(() => assertCanWriteDate('2026-12-13', atFour), /Past days are read-only/);
});

test('validateEntryPayload requires text or at least one attachment', () => {
  const now = new Date(2026, 11, 14, 12, 0, 0);
  assert.throws(
    () => validateEntryPayload({ dateKey: '2026-12-14', text: '   ', attachments: [], now }),
    /Add a line, a photo, or a voice note/,
  );

  const validText = validateEntryPayload({
    dateKey: '2026-12-14',
    text: '  Warm tea by the window  ',
    attachments: [],
    threadId: '  rose ',
    now,
  });
  assert.equal(validText.text, 'Warm tea by the window');
  assert.equal(validText.attachments.length, 0);
  assert.equal(validText.threadId, 'rose');
});

test('normalizeMediaAttachments preserves future media types like video', () => {
  const items = normalizeMediaAttachments([
    {
      id: 'm-1',
      type: 'video',
      blob: mockBlob,
      mimeType: 'video/mp4',
      meta: { durationMs: 4200 },
    },
    { id: '', type: 'photo', blob: mockBlob },
    { id: 'm-2', type: 'photo', blob: null },
  ]);

  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'm-1');
  assert.equal(items[0].type, 'video');
  assert.equal(items[0].meta.durationMs, 4200);
});
