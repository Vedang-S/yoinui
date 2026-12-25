export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;
export const FRIEND_CODE_RE = /^SKY-[A-Z0-9]{4}$/;

const textEncoder = new TextEncoder();

function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(input) {
  if (typeof input !== 'string' || !/^[A-Za-z0-9\-_]+$/.test(input)) {
    throw new Error('Invalid base64url signature.');
  }
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtleCrypto() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto is not available in this environment.');
  }
  return subtle;
}

/**
 * Normalizes user-entered friend codes like "sky 4829", "SKY4829", or "4829"
 * into canonical "SKY-XXXX", or returns null when invalid.
 *
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeFriendCode(raw) {
  if (typeof raw !== 'string') return null;
  const compact = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (compact.length === 4) {
    return `SKY-${compact}`;
  }
  if (compact.length === 7 && compact.startsWith('SKY')) {
    return `SKY-${compact.slice(3)}`;
  }
  return null;
}

/**
 * Validates that a JWK represents an ECDSA P-256 public key.
 *
 * @param {unknown} jwk
 * @returns {boolean}
 */
export function isValidP256PublicJwk(jwk) {
  return Boolean(
    jwk &&
      typeof jwk === 'object' &&
      jwk.kty === 'EC' &&
      jwk.crv === 'P-256' &&
      typeof jwk.x === 'string' &&
      jwk.x.length >= 20 &&
      typeof jwk.y === 'string' &&
      jwk.y.length >= 20,
  );
}

/**
 * Generates a fresh passwordless ECDSA P-256 device identity for signing
 * friend-sharing API requests.
 */
export async function generateDeviceIdentity() {
  const subtle = getSubtleCrypto();
  const keyPair = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );

  const rawPub = await subtle.exportKey('jwk', keyPair.publicKey);
  const rawPriv = await subtle.exportKey('jwk', keyPair.privateKey);
  const idBytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(idBytes);

  return {
    deviceId: bytesToHex(idBytes),
    publicKeyJwk: {
      kty: rawPub.kty,
      crv: rawPub.crv,
      x: rawPub.x,
      y: rawPub.y,
    },
    privateKeyJwk: {
      kty: rawPriv.kty,
      crv: rawPriv.crv,
      x: rawPriv.x,
      y: rawPriv.y,
      d: rawPriv.d,
    },
    createdAt: Date.now(),
  };
}

/**
 * Computes a lowercase hex SHA-256 digest of UTF-8 text.
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const subtle = getSubtleCrypto();
  const digest = await subtle.digest(
    'SHA-256',
    textEncoder.encode(typeof text === 'string' ? text : ''),
  );
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Builds the canonical request string signed by the device private key.
 */
export async function buildCanonicalPayload({
  method,
  pathname,
  timestamp,
  bodyText = '',
}) {
  const bodyHash = await sha256Hex(bodyText);
  return `${String(method || 'GET').toUpperCase()}\n${pathname}\n${timestamp}\n${bodyHash}`;
}

/**
 * Produces signed authentication headers for a friend-sharing API request.
 */
export async function signRequestHeaders({
  deviceId,
  privateKeyJwk,
  method,
  pathname,
  bodyText = '',
  timestamp = Date.now(),
}) {
  const subtle = getSubtleCrypto();
  const key = await subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const canonical = await buildCanonicalPayload({
    method,
    pathname,
    timestamp,
    bodyText,
  });

  const sigBuffer = await subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    textEncoder.encode(canonical),
  );

  return {
    'x-yoinui-device': String(deviceId),
    'x-yoinui-timestamp': String(timestamp),
    'x-yoinui-signature': bytesToBase64Url(new Uint8Array(sigBuffer)),
  };
}

/**
 * Verifies signed authentication headers using the device's P-256 public JWK.
 */
export async function verifySignedRequest({
  publicKeyJwk,
  method,
  pathname,
  timestamp,
  signature,
  bodyText = '',
  nowMs = Date.now(),
}) {
  if (!isValidP256PublicJwk(publicKeyJwk)) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  if (Math.abs(nowMs - tsNum) > SIGNATURE_MAX_SKEW_MS) return false;

  let sigBytes;
  try {
    sigBytes = base64UrlToBytes(signature);
  } catch {
    return false;
  }

  try {
    const subtle = getSubtleCrypto();
    const key = await subtle.importKey(
      'jwk',
      {
        kty: publicKeyJwk.kty,
        crv: publicKeyJwk.crv,
        x: publicKeyJwk.x,
        y: publicKeyJwk.y,
      },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );

    const canonical = await buildCanonicalPayload({
      method,
      pathname,
      timestamp: String(timestamp),
      bodyText,
    });

    return await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      sigBytes,
      textEncoder.encode(canonical),
    );
  } catch {
    return false;
  }
}
