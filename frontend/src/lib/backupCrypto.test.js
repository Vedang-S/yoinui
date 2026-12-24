import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  base64ToBytes,
  bytesToBase64,
  decryptKeepsakeEnvelope,
  encryptKeepsakeArchive,
  parseBackupEnvelope,
  serializeKeepsakeArchive,
} from './backupCrypto.js';

test('bytesToBase64 and base64ToBytes round-trip large >100KB buffers without stack overflow', () => {
  const bytes = new Uint8Array(120_000);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = (i * 31) & 0xff;
  }

  const encoded = bytesToBase64(bytes);
  const decoded = base64ToBytes(encoded);
  assert.equal(decoded.length, bytes.length);
  assert.deepEqual(decoded, bytes);
});

test('serialize -> encrypt -> parse -> decrypt round-trips entries, themes, settings, and binary media', async () => {
  const photoBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 42, 99]);
  const videoBytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112]);

  const archive = await serializeKeepsakeArchive({
    exportedAt: '2026-12-14T03:45:00.000Z',
    months: [{ monthKey: '2026-12', themeId: 'indigo-linen', createdAt: 1000, updatedAt: 2000 }],
    settings: [{ key: 'favouriteThemeId', value: 'indigo-linen' }],
    entries: [
      {
        dateKey: '2026-12-13',
        monthKey: '2026-12',
        day: 13,
        seed: 7711,
        threadId: 'gold',
        text: 'Warm tea before bed.',
        mediaIds: ['m-photo', 'm-vid'],
        stitchedTime: '21:42',
        createdAt: 1500,
        updatedAt: 1600,
      },
    ],
    media: [
      {
        id: 'm-photo',
        entryDateKey: '2026-12-13',
        type: 'photo',
        mimeType: 'image/png',
        meta: { align: 'center', size: 'medium', tiltDeg: -1.5, rotationDeg: 0 },
        createdAt: 1550,
        blob: new Blob([photoBytes], { type: 'image/png' }),
      },
      {
        id: 'm-vid',
        entryDateKey: '2026-12-13',
        type: 'video',
        mimeType: 'video/mp4',
        meta: { durationSec: 4 },
        createdAt: 1560,
        blob: new Blob([videoBytes], { type: 'video/mp4' }),
      },
    ],
    customThemes: [
      {
        id: 'custom-night-moss',
        name: 'Night moss',
        isCustom: true,
        colorScheme: 'dark',
        colors: { cloth: '#101f19', thread: '#ebe7da', threadGold: '#d9b26a' },
      },
    ],
  });

  const envelope = await encryptKeepsakeArchive(archive, 'starlight-passphrase', {
    iterations: 2000,
  });

  assert.equal(envelope.format, BACKUP_FORMAT);
  assert.equal(envelope.version, BACKUP_VERSION);
  assert.equal(envelope.kdf.iterations, 2000);

  const parsed = parseBackupEnvelope(JSON.stringify(envelope));
  const restored = await decryptKeepsakeEnvelope(parsed, 'starlight-passphrase');

  assert.equal(restored.counts.entries, 1);
  assert.equal(restored.counts.media, 2);
  assert.equal(restored.counts.months, 1);
  assert.equal(restored.entries[0].text, 'Warm tea before bed.');
  assert.equal(restored.entries[0].stitchedTime, '21:42');
  assert.equal(restored.months[0].themeId, 'indigo-linen');
  assert.equal(restored.settings[0].value, 'indigo-linen');

  const restoredPhoto = new Uint8Array(await restored.media[0].blob.arrayBuffer());
  const restoredVideo = new Uint8Array(await restored.media[1].blob.arrayBuffer());
  assert.deepEqual(restoredPhoto, photoBytes);
  assert.deepEqual(restoredVideo, videoBytes);
  assert.equal(restored.media[1].type, 'video');
  assert.equal(restored.customThemes.length, 1);
  assert.equal(restored.customThemes[0].id, 'custom-night-moss');
  assert.equal(restored.customThemes[0].name, 'Night moss');
});

test('decryptKeepsakeEnvelope rejects wrong passphrase and tampered ciphertext or AAD', async () => {
  const archive = await serializeKeepsakeArchive({
    entries: [
      {
        dateKey: '2026-12-14',
        monthKey: '2026-12',
        day: 14,
        seed: 123,
        text: 'Quiet morning.',
        mediaIds: [],
      },
    ],
  });

  const envelope = await encryptKeepsakeArchive(archive, 'correct-horse-battery', {
    iterations: 2000,
  });

  await assert.rejects(
    decryptKeepsakeEnvelope(envelope, 'wrong-passphrase'),
    /That passphrase didn't open this backup/,
  );

  // Tamper ciphertext bytes
  const cipherBytes = base64ToBytes(envelope.ciphertext);
  cipherBytes[0] ^= 0xff;
  const tamperedCipher = { ...envelope, ciphertext: bytesToBase64(cipherBytes) };
  await assert.rejects(
    decryptKeepsakeEnvelope(tamperedCipher, 'correct-horse-battery'),
    /That passphrase didn't open this backup/,
  );

  // Tamper authenticated KDF metadata (AAD mismatch)
  const tamperedHeader = {
    ...envelope,
    kdf: { ...envelope.kdf, iterations: 2001 },
  };
  await assert.rejects(
    decryptKeepsakeEnvelope(tamperedHeader, 'correct-horse-battery'),
    /That passphrase didn't open this backup/,
  );
});

test('parseBackupEnvelope rejects non-backup JSON and newer unsupported versions cleanly', () => {
  assert.throws(
    () => parseBackupEnvelope('{not json'),
    /does not look like a Yoinui backup/,
  );
  assert.throws(
    () => parseBackupEnvelope(JSON.stringify({ hello: 'world' })),
    /does not look like a Yoinui backup/,
  );
  assert.throws(
    () =>
      parseBackupEnvelope(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: 99,
        }),
      ),
    /newer version of Yoinui/,
  );
});
