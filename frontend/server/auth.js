import {
  isValidP256PublicJwk,
  verifySignedRequest,
} from '../src/lib/friendCrypto.js';
import { getSql } from './db.js';

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

/**
 * Authenticates an incoming Vercel Web Request signed by the device's ECDSA
 * P-256 private key. For first-time registration on `/api/profile`, set
 * `{ allowUnregistered: true }` so the request is verified against the
 * supplied `body.publicKeyJwk`.
 *
 * @param {Request} request
 * @param {{ allowUnregistered?: boolean }} [options]
 */
export async function authenticateRequest(
  request,
  { allowUnregistered = false } = {},
) {
  const deviceId = (request.headers.get('x-yoinui-device') || '').trim();
  const timestamp = (request.headers.get('x-yoinui-timestamp') || '').trim();
  const signature = (request.headers.get('x-yoinui-signature') || '').trim();

  if (!deviceId || !timestamp || !signature) {
    throw createHttpError(401, 'Missing device signature headers.');
  }
  if (!/^[a-f0-9]{16,64}$/i.test(deviceId)) {
    throw createHttpError(401, 'Invalid device identifier.');
  }

  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const bodyText =
    method === 'GET' || method === 'HEAD' ? '' : await request.text();

  let body = null;
  if (bodyText) {
    try {
      body = JSON.parse(bodyText);
    } catch {
      throw createHttpError(400, 'Request body must be valid JSON.');
    }
  }

  const sql = await getSql();
  const rows = await sql`
    SELECT device_id, public_key_jwk, display_name, friend_code
    FROM yoinui_devices
    WHERE device_id = ${deviceId}
    LIMIT 1
  `;
  const deviceRow = rows[0] ?? null;

  if (deviceRow) {
    let storedPublicKey = deviceRow.public_key_jwk;
    if (typeof storedPublicKey === 'string') {
      try {
        storedPublicKey = JSON.parse(storedPublicKey);
      } catch {
        storedPublicKey = null;
      }
    }
    const valid = await verifySignedRequest({
      publicKeyJwk: storedPublicKey,
      method,
      pathname: url.pathname,
      timestamp,
      signature,
      bodyText,
    });
    if (!valid) {
      throw createHttpError(401, 'Invalid or expired device signature.');
    }
    return {
      sql,
      deviceId,
      deviceRow,
      body,
      publicKeyJwk: storedPublicKey,
      url,
    };
  }

  if (!allowUnregistered) {
    throw createHttpError(401, 'Create your friend code first to connect.');
  }

  const suppliedKey = body?.publicKeyJwk;
  if (!isValidP256PublicJwk(suppliedKey)) {
    throw createHttpError(400, 'Valid P-256 public key is required.');
  }

  const cleanPublicKey = {
    kty: suppliedKey.kty,
    crv: suppliedKey.crv,
    x: suppliedKey.x,
    y: suppliedKey.y,
  };

  const valid = await verifySignedRequest({
    publicKeyJwk: cleanPublicKey,
    method,
    pathname: url.pathname,
    timestamp,
    signature,
    bodyText,
  });
  if (!valid) {
    throw createHttpError(401, 'Invalid or expired device signature.');
  }

  return {
    sql,
    deviceId,
    deviceRow: null,
    body,
    publicKeyJwk: cleanPublicKey,
    url,
  };
}
