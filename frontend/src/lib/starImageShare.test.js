import assert from 'node:assert/strict';
import test from 'node:test';
import { shareStarPngBlob } from './starImageShare.js';

const SAMPLE_BLOB = new Blob([new Uint8Array([137, 80, 78, 71])], {
  type: 'image/png',
});

test('shareStarPngBlob uses native navigator.share with PNG file when supported', async () => {
  let sharedPayload = null;
  const mockNav = {
    canShare: ({ files }) => Array.isArray(files) && files[0]?.type === 'image/png',
    share: async (payload) => {
      sharedPayload = payload;
    },
  };

  const result = await shareStarPngBlob({
    blob: SAMPLE_BLOB,
    filename: 'yoinui-2026-12-25.png',
    nav: mockNav,
    ClipboardItemCtor: null,
  });

  assert.equal(result.method, 'native-share');
  assert.equal(result.message, 'Shared');
  assert.equal(sharedPayload.files.length, 1);
  assert.equal(sharedPayload.files[0].name, 'yoinui-2026-12-25.png');
  assert.equal(sharedPayload.files[0].type, 'image/png');
});

test('shareStarPngBlob cancels quietly on AbortError without falling back', async () => {
  let downloaded = false;
  let clipboardCalled = false;
  const mockNav = {
    canShare: () => true,
    share: async () => {
      const err = new Error('User cancelled');
      err.name = 'AbortError';
      throw err;
    },
    clipboard: {
      write: async () => {
        clipboardCalled = true;
      },
    },
  };

  const result = await shareStarPngBlob({
    blob: SAMPLE_BLOB,
    filename: 'star.png',
    nav: mockNav,
    ClipboardItemCtor: class MockClipboardItem {},
    onDownloadFallback: () => {
      downloaded = true;
    },
  });

  assert.equal(result.method, 'cancelled');
  assert.equal(result.message, '');
  assert.equal(clipboardCalled, false);
  assert.equal(downloaded, false);
});

test('shareStarPngBlob falls back to clipboard PNG copy when file share is unavailable', async () => {
  let writtenItems = null;
  class MockClipboardItem {
    constructor(data) {
      this.data = data;
    }
  }
  const mockNav = {
    clipboard: {
      write: async (items) => {
        writtenItems = items;
      },
    },
  };

  const result = await shareStarPngBlob({
    blob: SAMPLE_BLOB,
    filename: 'star.png',
    nav: mockNav,
    ClipboardItemCtor: MockClipboardItem,
  });

  assert.equal(result.method, 'clipboard');
  assert.match(result.message, /copied/i);
  assert.equal(writtenItems.length, 1);
  assert.equal(writtenItems[0].data['image/png'], SAMPLE_BLOB);
});

test('shareStarPngBlob falls back to download when share and clipboard are unavailable', async () => {
  let downloadedArgs = null;

  const result = await shareStarPngBlob({
    blob: SAMPLE_BLOB,
    filename: 'yoinui-fallback.png',
    nav: {},
    ClipboardItemCtor: null,
    onDownloadFallback: (blob, filename) => {
      downloadedArgs = { blob, filename };
    },
  });

  assert.equal(result.method, 'download');
  assert.equal(downloadedArgs.blob, SAMPLE_BLOB);
  assert.equal(downloadedArgs.filename, 'yoinui-fallback.png');
});
