import { useEffect, useState } from 'react';

/**
 * Safely manages an object URL for a Blob, revoking it on change or unmount.
 *
 * @param {Blob | null | undefined} blob
 * @returns {string}
 */
export function useBlobUrl(blob) {
  const [urlState, setUrlState] = useState({ blob: null, url: '' });

  useEffect(() => {
    if (!blob) return undefined;
    let cancelled = false;
    const objectUrl = URL.createObjectURL(blob);
    queueMicrotask(() => {
      if (!cancelled) {
        setUrlState({ blob, url: objectUrl });
      }
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return blob && urlState.blob === blob ? urlState.url : '';
}
