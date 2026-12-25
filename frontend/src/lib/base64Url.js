const CHUNK_SIZE = 0x8000;

/**
 * Encodes a Uint8Array into URL-safe base64 without padding, chunking large
 * buffers safely to avoid call-stack limits.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToBase64Url(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    let binary = '';
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Decodes a URL-safe unpadded base64 string into a Uint8Array.
 *
 * @param {string} input
 * @param {string} [errorMessage]
 * @returns {Uint8Array}
 */
export function base64UrlToBytes(
  input,
  errorMessage = 'Invalid base64url input.',
) {
  if (typeof input !== 'string' || !/^[A-Za-z0-9\-_]+$/.test(input)) {
    throw new Error(errorMessage);
  }
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');

  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new Error(errorMessage);
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
