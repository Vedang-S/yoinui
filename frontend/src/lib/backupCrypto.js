export const BACKUP_FORMAT = 'yoinui-backup';
export const BACKUP_VERSION = 1;
export const PBKDF2_ITERATIONS = 310000;
export const MIN_PASSPHRASE_LENGTH = 8;

const BASE64_CHUNK_SIZE = 8192;

/**
 * Checks whether standard Web Crypto APIs needed for authenticated encryption
 * are available in the current runtime.
 *
 * @returns {boolean}
 */
export function isWebCryptoAvailable() {
  return Boolean(globalThis.crypto?.subtle && globalThis.crypto?.getRandomValues);
}

/**
 * Converts a Uint8Array to base64 using bounded chunks to avoid call-stack limits
 * on larger photo or voice note blobs.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function bytesToBase64(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('bytesToBase64 expects a Uint8Array.');
  }
  const chunks = [];
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + BASE64_CHUNK_SIZE);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

/**
 * Decodes a base64 string into a Uint8Array.
 *
 * @param {string} base64
 * @returns {Uint8Array}
 */
export function base64ToBytes(base64) {
  if (typeof base64 !== 'string') {
    throw new TypeError('base64ToBytes expects a base64 string.');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readMediaBytes(blob) {
  if (blob instanceof Uint8Array) return blob;
  if (ArrayBuffer.isView(blob)) {
    return new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength);
  }
  if (blob instanceof ArrayBuffer) {
    return new Uint8Array(blob);
  }
  if (blob && typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error('Attachment media could not be read for backup.');
}

/**
 * Converts Dexie keepsake stores (including binary media Blobs) into a
 * self-contained, JSON-serializable archive payload ready for encryption.
 */
export async function serializeKeepsakeArchive({
  months = [],
  settings = [],
  entries = [],
  media = [],
  customThemes = [],
  exportedAt = new Date().toISOString(),
}) {
  const serializedMedia = [];

  for (const item of media) {
    if (!item || typeof item !== 'object' || !item.blob) continue;
    const bytes = await readMediaBytes(item.blob);
    serializedMedia.push({
      id: String(item.id),
      entryDateKey: String(item.entryDateKey),
      type: String(item.type || 'photo'),
      mimeType:
        typeof item.mimeType === 'string' && item.mimeType.trim()
          ? item.mimeType.trim()
          : item.blob.type || 'application/octet-stream',
      meta: item.meta && typeof item.meta === 'object' ? { ...item.meta } : {},
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : undefined,
      dataBase64: bytesToBase64(bytes),
    });
  }

  return {
    schemaVersion: 1,
    app: 'yoinui',
    exportedAt,
    counts: {
      entries: entries.length,
      media: serializedMedia.length,
      months: months.length,
    },
    months: months.map((m) => ({ ...m })),
    settings: settings.map((s) => ({ ...s })),
    entries: entries.map((e) => ({ ...e })),
    media: serializedMedia,
    customThemes: Array.isArray(customThemes)
      ? customThemes
          .filter((t) => t && typeof t === 'object' && typeof t.id === 'string')
          .map((t) => ({ ...t }))
      : [],
  };
}

/**
 * Validates a decrypted archive payload and restores each media attachment's
 * binary Blob so it can be previewed or restored cleanly into IndexedDB.
 */
export function deserializeKeepsakeArchive(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object') {
    throw new Error('This backup payload is unreadable or corrupted.');
  }

  if (rawPayload.schemaVersion !== 1) {
    throw new Error(
      `This backup uses archive schema v${rawPayload.schemaVersion ?? 'unknown'}, which is not supported by this version of Yoinui.`,
    );
  }

  const { months, settings, entries, media } = rawPayload;
  if (
    !Array.isArray(months) ||
    !Array.isArray(settings) ||
    !Array.isArray(entries) ||
    !Array.isArray(media)
  ) {
    throw new Error('Backup data is missing required keepsake collections.');
  }

  const normalizedEntries = entries.map((entry) => {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.dateKey !== 'string' ||
      !entry.dateKey.trim() ||
      typeof entry.monthKey !== 'string' ||
      !entry.monthKey.trim() ||
      typeof entry.day !== 'number' ||
      !Number.isFinite(entry.day)
    ) {
      throw new Error('Backup contains an invalid star entry.');
    }
    return {
      dateKey: entry.dateKey.trim(),
      monthKey: entry.monthKey.trim(),
      day: entry.day,
      seed: entry.seed,
      threadId: typeof entry.threadId === 'string' ? entry.threadId : null,
      text: typeof entry.text === 'string' ? entry.text : '',
      mediaIds: Array.isArray(entry.mediaIds) ? [...entry.mediaIds] : [],
      stitchedTime:
        typeof entry.stitchedTime === 'string' && entry.stitchedTime.trim()
          ? entry.stitchedTime.trim()
          : null,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  });

  const normalizedMonths = months
    .filter(
      (m) =>
        m &&
        typeof m === 'object' &&
        typeof m.monthKey === 'string' &&
        typeof m.themeId === 'string',
    )
    .map((m) => ({
      monthKey: m.monthKey,
      themeId: m.themeId,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    }));

  const normalizedSettings = settings
    .filter((s) => s && typeof s === 'object' && typeof s.key === 'string')
    .map((s) => ({
      key: s.key,
      value: s.value,
    }));

  const normalizedMedia = media.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      typeof item.entryDateKey !== 'string' ||
      typeof item.dataBase64 !== 'string'
    ) {
      throw new Error('Backup contains a damaged media attachment.');
    }
    const mimeType =
      typeof item.mimeType === 'string' && item.mimeType.trim()
        ? item.mimeType.trim()
        : 'application/octet-stream';
    const bytes = base64ToBytes(item.dataBase64);
    const blob = new Blob([bytes], { type: mimeType });

    return {
      id: item.id,
      entryDateKey: item.entryDateKey,
      type: typeof item.type === 'string' && item.type.trim() ? item.type.trim() : 'photo',
      blob,
      mimeType,
      meta: item.meta && typeof item.meta === 'object' ? { ...item.meta } : {},
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : undefined,
    };
  });

  return {
    schemaVersion: 1,
    exportedAt:
      typeof rawPayload.exportedAt === 'string' ? rawPayload.exportedAt : null,
    counts: {
      entries: normalizedEntries.length,
      media: normalizedMedia.length,
      months: normalizedMonths.length,
    },
    months: normalizedMonths,
    settings: normalizedSettings,
    entries: normalizedEntries,
    media: normalizedMedia,
    customThemes: Array.isArray(rawPayload.customThemes)
      ? rawPayload.customThemes
          .filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && t.id.trim())
          .map((t) => ({ ...t }))
      : [],
  };
}

function buildEnvelopeAadBytes({ format, version, kdf, cipher }) {
  const aadJson = JSON.stringify({
    format,
    version,
    kdf: {
      name: kdf.name,
      hash: kdf.hash,
      iterations: kdf.iterations,
      salt: kdf.salt,
    },
    cipher: {
      name: cipher.name,
      iv: cipher.iv,
    },
  });
  return new TextEncoder().encode(aadJson);
}

async function deriveAesGcmKey(passphrase, saltBytes, iterations, usage) {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    [usage],
  );
}

/**
 * Encrypts a serialized keepsake archive using PBKDF2-SHA256 + AES-256-GCM,
 * binding envelope KDF/cipher parameters as authenticated AAD.
 */
export async function encryptKeepsakeArchive(archivePayload, passphrase, options = {}) {
  if (!isWebCryptoAvailable()) {
    throw new Error('Encrypted backups need browser Web Crypto support.');
  }
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(
      `Choose a passphrase with at least ${MIN_PASSPHRASE_LENGTH} characters.`,
    );
  }

  const iterations =
    typeof options.iterations === 'number' &&
    Number.isFinite(options.iterations) &&
    options.iterations >= 1000
      ? Math.round(options.iterations)
      : PBKDF2_ITERATIONS;

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const ivBytes = crypto.getRandomValues(new Uint8Array(12));

  const headerMeta = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations,
      salt: bytesToBase64(saltBytes),
    },
    cipher: {
      name: 'AES-GCM',
      iv: bytesToBase64(ivBytes),
    },
  };

  const aesKey = await deriveAesGcmKey(passphrase, saltBytes, iterations, 'encrypt');
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(archivePayload));
  const aadBytes = buildEnvelopeAadBytes(headerMeta);

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: ivBytes,
      additionalData: aadBytes,
    },
    aesKey,
    plaintextBytes,
  );

  return {
    ...headerMeta,
    createdAt: archivePayload?.exportedAt ?? new Date().toISOString(),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

/**
 * Parses and validates the structural envelope of a `.yoinui` backup file before
 * asking the user to decrypt it.
 */
export function parseBackupEnvelope(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('This file is empty.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('This file does not look like a Yoinui backup.');
  }

  if (!parsed || typeof parsed !== 'object' || parsed.format !== BACKUP_FORMAT) {
    throw new Error('This file does not look like a Yoinui backup.');
  }

  if (parsed.version !== BACKUP_VERSION) {
    if (typeof parsed.version === 'number' && parsed.version > BACKUP_VERSION) {
      throw new Error(
        `This backup was made with a newer version of Yoinui (v${parsed.version}). Update the app before restoring it.`,
      );
    }
    throw new Error('This backup version is not supported.');
  }

  const { kdf, cipher, ciphertext } = parsed;
  if (
    !kdf ||
    kdf.name !== 'PBKDF2' ||
    kdf.hash !== 'SHA-256' ||
    typeof kdf.iterations !== 'number' ||
    !Number.isFinite(kdf.iterations) ||
    kdf.iterations < 1000 ||
    typeof kdf.salt !== 'string' ||
    !kdf.salt
  ) {
    throw new Error('Backup key metadata is missing or damaged.');
  }

  if (
    !cipher ||
    cipher.name !== 'AES-GCM' ||
    typeof cipher.iv !== 'string' ||
    !cipher.iv
  ) {
    throw new Error('Backup cipher metadata is missing or damaged.');
  }

  if (typeof ciphertext !== 'string' || !ciphertext) {
    throw new Error('Backup contents are missing.');
  }

  return parsed;
}

/**
 * Decrypts and validates a parsed `.yoinui` envelope using the user's passphrase.
 */
export async function decryptKeepsakeEnvelope(envelope, passphrase) {
  if (!isWebCryptoAvailable()) {
    throw new Error('Encrypted backups need browser Web Crypto support.');
  }
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('Enter your backup passphrase first.');
  }

  const validated = parseBackupEnvelope(JSON.stringify(envelope));
  const saltBytes = base64ToBytes(validated.kdf.salt);
  const ivBytes = base64ToBytes(validated.cipher.iv);
  const ciphertextBytes = base64ToBytes(validated.ciphertext);
  const aadBytes = buildEnvelopeAadBytes(validated);

  const aesKey = await deriveAesGcmKey(
    passphrase,
    saltBytes,
    validated.kdf.iterations,
    'decrypt',
  );

  let decryptedBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes,
        additionalData: aadBytes,
      },
      aesKey,
      ciphertextBytes,
    );
  } catch {
    throw new Error(
      "That passphrase didn't open this backup. Check for typos and try again.",
    );
  }

  let archivePayload;
  try {
    archivePayload = JSON.parse(new TextDecoder().decode(decryptedBuffer));
  } catch {
    throw new Error('Backup decrypted, but its contents appear damaged.');
  }

  return deserializeKeepsakeArchive(archivePayload);
}
