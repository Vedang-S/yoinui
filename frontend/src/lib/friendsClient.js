import {
  getCachedFriends,
  getCachedFriendStarsForMonth,
  getFriendIdentity,
  saveCachedFriends,
  saveCachedFriendStarsForMonth,
  saveFriendIdentity,
} from '../db/database.js';
import {
  generateDeviceIdentity,
  signRequestHeaders,
} from './friendCrypto.js';

const SERVER_UNAVAILABLE_MSG =
  'Friend sharing server is not connected yet. Deploy with DATABASE_URL on Vercel to enable it.';

/**
 * Loads the device's local ECDSA P-256 identity, generating and storing a new
 * one inside IndexedDB on first use.
 */
export async function ensureLocalDeviceIdentity() {
  const existing = await getFriendIdentity();
  if (
    existing?.deviceId &&
    existing?.privateKeyJwk &&
    existing?.publicKeyJwk
  ) {
    return existing;
  }
  const fresh = await generateDeviceIdentity();
  const record = {
    ...fresh,
    displayName: '',
    friendCode: null,
    registered: false,
  };
  await saveFriendIdentity(record);
  return record;
}

async function signedApiFetch(pathWithQuery, { method = 'GET', bodyObj } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('You are offline right now.');
    err.offline = true;
    throw err;
  }

  const identity = await ensureLocalDeviceIdentity();
  const url = new URL(pathWithQuery, window.location.origin);
  const upperMethod = method.toUpperCase();
  const bodyText =
    bodyObj !== undefined && upperMethod !== 'GET' && upperMethod !== 'HEAD'
      ? JSON.stringify(bodyObj)
      : '';

  const authHeaders = await signRequestHeaders({
    deviceId: identity.deviceId,
    privateKeyJwk: identity.privateKeyJwk,
    method: upperMethod,
    pathname: url.pathname,
    bodyText,
  });

  const headers = {
    ...authHeaders,
  };
  if (bodyText) {
    headers['content-type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${url.pathname}${url.search}`, {
      method: upperMethod,
      headers,
      body: bodyText || undefined,
    });
  } catch {
    throw new Error('Could not reach the friend sharing server.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(SERVER_UNAVAILABLE_MSG);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(SERVER_UNAVAILABLE_MSG);
  }

  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error
        ? data.error
        : response.status === 404 || response.status === 503
          ? SERVER_UNAVAILABLE_MSG
          : 'Could not complete that request right now.';
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

/**
 * Registers this device and gets a SKY-XXXX friend code, or updates the user's
 * display name when already registered.
 */
export async function registerOrUpdateFriendProfile(displayName) {
  const identity = await ensureLocalDeviceIdentity();
  const data = await signedApiFetch('/api/profile', {
    method: 'POST',
    bodyObj: {
      displayName,
      publicKeyJwk: identity.publicKeyJwk,
    },
  });

  const updated = {
    ...identity,
    displayName: data.displayName,
    friendCode: data.friendCode,
    registered: true,
    updatedAt: Date.now(),
  };
  await saveFriendIdentity(updated);
  return updated;
}

/**
 * Fetches paired friends from the server and refreshes the local offline cache.
 */
export async function fetchFriendsList() {
  try {
    const data = await signedApiFetch('/api/friends');
    const friends = Array.isArray(data?.friends) ? data.friends : [];
    await saveCachedFriends(friends);
    return { friends, fromCache: false };
  } catch (err) {
    const cached = await getCachedFriends();
    if (err?.offline) {
      return { friends: cached, fromCache: true };
    }
    throw err;
  }
}

/**
 * Mutually pairs this device with a friend using their SKY-XXXX code.
 */
export async function pairWithFriendCode(code) {
  const data = await signedApiFetch('/api/friends', {
    method: 'POST',
    bodyObj: { friendCode: code },
  });
  const cached = await getCachedFriends();
  const friend = data.friend;
  const next = friend
    ? [
        ...cached.filter((item) => item.deviceId !== friend.deviceId),
        friend,
      ]
    : cached;
  await saveCachedFriends(next);
  return { friend, friends: next };
}

/**
 * Removes a friend link and updates local cache.
 */
export async function removeFriend(friendId) {
  await signedApiFetch(
    `/api/friends?friendId=${encodeURIComponent(friendId)}`,
    { method: 'DELETE' },
  );
  const cached = await getCachedFriends();
  const next = cached.filter((item) => item.deviceId !== friendId);
  await saveCachedFriends(next);
  return { friends: next };
}

/**
 * Loads friends' shared stars for a given month ('YYYY-MM'), falling back to
 * the local cache while offline.
 */
export async function fetchMonthFriendStars(monthKey) {
  const identity = await getFriendIdentity();
  if (!identity?.registered) {
    return { stars: [], ownSharedDates: [], fromCache: true };
  }
  try {
    const data = await signedApiFetch(
      `/api/stars?month=${encodeURIComponent(monthKey)}`,
    );
    const stars = Array.isArray(data?.stars) ? data.stars : [];
    const ownSharedDates = Array.isArray(data?.ownSharedDates)
      ? data.ownSharedDates
      : [];
    await saveCachedFriendStarsForMonth(monthKey, stars);
    return { stars, ownSharedDates, fromCache: false };
  } catch {
    const cached = await getCachedFriendStarsForMonth(monthKey);
    return { stars: cached, ownSharedDates: [], fromCache: true };
  }
}

/**
 * Publishes or updates today's opted-in shared text/sketch star for paired friends.
 */
export async function publishSharedStar({
  dateKey,
  text,
  threadId,
  stitchedTime,
  seed,
  sketch = null,
}) {
  return signedApiFetch('/api/stars', {
    method: 'POST',
    bodyObj: { dateKey, text, threadId, stitchedTime, seed, sketch },
  });
}

/**
 * Removes a previously shared star from friends' views.
 */
export async function unshareSharedStar(dateKey) {
  return signedApiFetch(`/api/stars?dateKey=${encodeURIComponent(dateKey)}`, {
    method: 'DELETE',
  });
}
