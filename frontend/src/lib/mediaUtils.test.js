import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatDuration,
  MAX_VIDEO_BYTES,
  prepareMediaAttachment,
  validateVideoMetadata,
} from './mediaUtils.js';

test('formatDuration renders milliseconds as m:ss safely', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(4200), '0:04');
  assert.equal(formatDuration(65000), '1:05');
  assert.equal(formatDuration(NaN), '0:00');
  assert.equal(formatDuration(-100), '0:00');
});

test('validateVideoMetadata accepts clips up to 5s (with encoding tolerance) and rejects invalid or oversized clips', () => {
  assert.deepEqual(
    validateVideoMetadata({ durationSec: 4.8, sizeBytes: 1024 * 1024 }),
    { durationMs: 4800 },
  );
  assert.deepEqual(
    validateVideoMetadata({ durationSec: 5.2, sizeBytes: MAX_VIDEO_BYTES }),
    { durationMs: 5200 },
  );
  assert.throws(
    () => validateVideoMetadata({ durationSec: 5.5, sizeBytes: 5000 }),
    /up to 5 seconds/i,
  );
  assert.throws(
    () => validateVideoMetadata({ durationSec: 0, sizeBytes: 5000 }),
    /Could not read/i,
  );
  assert.throws(
    () => validateVideoMetadata({ durationSec: NaN, sizeBytes: 5000 }),
    /Could not read/i,
  );
  assert.throws(
    () => validateVideoMetadata({ durationSec: 3, sizeBytes: MAX_VIDEO_BYTES + 1 }),
    /too large/i,
  );
});

test('prepareMediaAttachment rejects non-image and non-video files cleanly', async () => {
  await assert.rejects(
    () => prepareMediaAttachment({ type: 'application/pdf', size: 100 }),
    /photo or a short video/i,
  );
  await assert.rejects(
    () => prepareMediaAttachment(null),
    /photo or a short video/i,
  );
});
