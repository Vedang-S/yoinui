import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateDeviceIdentity,
  normalizeFriendCode,
  SIGNATURE_MAX_SKEW_MS,
  signRequestHeaders,
  verifySignedRequest,
} from './friendCrypto.js';

test('normalizeFriendCode accepts common input shapes and rejects invalid codes', () => {
  assert.equal(normalizeFriendCode('SKY-4829'), 'SKY-4829');
  assert.equal(normalizeFriendCode('sky 4829'), 'SKY-4829');
  assert.equal(normalizeFriendCode('skyab2c'), 'SKY-AB2C');
  assert.equal(normalizeFriendCode(' ab2c '), 'SKY-AB2C');
  assert.equal(normalizeFriendCode(''), null);
  assert.equal(normalizeFriendCode('SKY-12'), null);
  assert.equal(normalizeFriendCode('TOO-LONG-CODE'), null);
});

test('device identity signs and verifies requests cleanly', async () => {
  const identity = await generateDeviceIdentity();
  const bodyText = JSON.stringify({ displayName: 'Mina' });
  const nowMs = Date.now();

  const headers = await signRequestHeaders({
    deviceId: identity.deviceId,
    privateKeyJwk: identity.privateKeyJwk,
    method: 'POST',
    pathname: '/api/profile',
    bodyText,
    timestamp: nowMs,
  });

  const ok = await verifySignedRequest({
    publicKeyJwk: identity.publicKeyJwk,
    method: 'POST',
    pathname: '/api/profile',
    timestamp: headers['x-yoinui-timestamp'],
    signature: headers['x-yoinui-signature'],
    bodyText,
    nowMs,
  });

  assert.equal(ok, true);
});

test('rejects tampered body, wrong public key, and expired timestamps', async () => {
  const identity = await generateDeviceIdentity();
  const other = await generateDeviceIdentity();
  const bodyText = JSON.stringify({ dateKey: '2026-12-25', text: 'Warm soup' });
  const nowMs = Date.now();

  const headers = await signRequestHeaders({
    deviceId: identity.deviceId,
    privateKeyJwk: identity.privateKeyJwk,
    method: 'POST',
    pathname: '/api/stars',
    bodyText,
    timestamp: nowMs,
  });

  const tampered = await verifySignedRequest({
    publicKeyJwk: identity.publicKeyJwk,
    method: 'POST',
    pathname: '/api/stars',
    timestamp: headers['x-yoinui-timestamp'],
    signature: headers['x-yoinui-signature'],
    bodyText: JSON.stringify({ dateKey: '2026-12-25', text: 'Changed text' }),
    nowMs,
  });
  assert.equal(tampered, false);

  const wrongKey = await verifySignedRequest({
    publicKeyJwk: other.publicKeyJwk,
    method: 'POST',
    pathname: '/api/stars',
    timestamp: headers['x-yoinui-timestamp'],
    signature: headers['x-yoinui-signature'],
    bodyText,
    nowMs,
  });
  assert.equal(wrongKey, false);

  const expired = await verifySignedRequest({
    publicKeyJwk: identity.publicKeyJwk,
    method: 'POST',
    pathname: '/api/stars',
    timestamp: headers['x-yoinui-timestamp'],
    signature: headers['x-yoinui-signature'],
    bodyText,
    nowMs: nowMs + SIGNATURE_MAX_SKEW_MS + 1000,
  });
  assert.equal(expired, false);
});
