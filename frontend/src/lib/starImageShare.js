/**
 * Shares a rendered PNG keepsake star via the OS native share sheet (Instagram,
 * WhatsApp, Facebook, Messages, etc.) when supported, falling back cleanly to
 * clipboard image copy or direct download.
 *
 * @param {{
 *   blob: Blob,
 *   filename: string,
 *   nav?: Navigator | object | null,
 *   ClipboardItemCtor?: typeof ClipboardItem | null,
 *   onDownloadFallback?: (blob: Blob, filename: string) => void,
 * }} options
 * @returns {Promise<{ method: 'native-share' | 'clipboard' | 'download' | 'cancelled', message: string }>}
 */
export async function shareStarPngBlob({
  blob,
  filename,
  nav = typeof navigator !== 'undefined' ? navigator : null,
  ClipboardItemCtor =
    typeof globalThis !== 'undefined' ? globalThis.ClipboardItem : null,
  onDownloadFallback,
}) {
  if (!blob) {
    throw new Error('No image is ready to share yet.');
  }

  const fileName = filename || 'yoinui-star.png';
  const FileCtor = typeof File === 'function' ? File : null;

  if (nav && typeof nav.share === 'function' && FileCtor) {
    const file = new FileCtor([blob], fileName, { type: 'image/png' });
    const canShareFiles =
      typeof nav.canShare !== 'function' ||
      (() => {
        try {
          return Boolean(nav.canShare({ files: [file] }));
        } catch {
          return false;
        }
      })();

    if (canShareFiles) {
      try {
        await nav.share({ files: [file] });
        return { method: 'native-share', message: 'Shared' };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { method: 'cancelled', message: '' };
        }
        // Fall through cleanly to clipboard / download
      }
    }
  }

  if (
    nav &&
    typeof nav.clipboard?.write === 'function' &&
    typeof ClipboardItemCtor === 'function'
  ) {
    try {
      await nav.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
      return {
        method: 'clipboard',
        message: 'Image copied — paste anywhere to share',
      };
    } catch {
      // Fall through cleanly to download
    }
  }

  if (typeof onDownloadFallback === 'function') {
    onDownloadFallback(blob, fileName);
  }
  return {
    method: 'download',
    message: 'Saved PNG — ready to share from your device',
  };
}
