import { DEFAULT_PHOTO_LAYOUT } from './mediaLayout.js';

const MAX_PHOTO_DIMENSION = 1600;
const PHOTO_JPEG_QUALITY = 0.85;

/**
 * Generates a unique local ID for a media attachment.
 */
export function createMediaId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns the current timestamp in milliseconds.
 */
export function getNowMs() {
  return Date.now();
}

/**
 * Formats milliseconds into m:ss (e.g. '0:04', '1:12').
 *
 * @param {number} ms
 */
export function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

/**
 * Picks the best browser-supported audio MIME type for MediaRecorder.
 */
export function getSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function loadImageElement(objectUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Prepares an image File for local IndexedDB storage by downscaling very large
 * phone camera photos to at most 1600px on the longest edge. Falls back cleanly
 * to the original File blob if decoding or canvas export is unavailable.
 *
 * @param {File} file
 */
export async function preparePhotoAttachment(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }

  const id = createMediaId();
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    if (!srcW || !srcH) {
      return {
        id,
        type: 'photo',
        blob: file,
        mimeType: file.type,
        meta: { layout: { ...DEFAULT_PHOTO_LAYOUT } },
      };
    }

    const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    if (scale === 1 && file.size <= 900 * 1024) {
      return {
        id,
        type: 'photo',
        blob: file,
        mimeType: file.type,
        meta: { width, height, layout: { ...DEFAULT_PHOTO_LAYOUT } },
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        id,
        type: 'photo',
        blob: file,
        mimeType: file.type,
        meta: { width: srcW, height: srcH, layout: { ...DEFAULT_PHOTO_LAYOUT } },
      };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const exported = await canvasToBlob(canvas, targetMime, PHOTO_JPEG_QUALITY);

    if (exported && (exported.size < file.size || scale < 1)) {
      return {
        id,
        type: 'photo',
        blob: exported,
        mimeType: targetMime,
        meta: { width, height, layout: { ...DEFAULT_PHOTO_LAYOUT } },
      };
    }

    return {
      id,
      type: 'photo',
      blob: file,
      mimeType: file.type,
      meta: { width: srcW, height: srcH, layout: { ...DEFAULT_PHOTO_LAYOUT } },
    };
  } catch {
    return {
      id,
      type: 'photo',
      blob: file,
      mimeType: file.type || 'image/jpeg',
      meta: { layout: { ...DEFAULT_PHOTO_LAYOUT } },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
