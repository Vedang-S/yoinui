import { authenticateRequest } from '../server/auth.js';
import { errorResponse, jsonResponse } from '../server/db.js';
import { canonicalPairOrder } from '../server/friendsLogic.js';
import { normalizeFriendCode } from '../src/lib/friendCrypto.js';

export async function GET(request) {
  try {
    const { sql, deviceId } = await authenticateRequest(request);
    const rows = await sql`
      SELECT
        d.device_id,
        d.display_name,
        d.friend_code,
        f.created_at AS paired_at
      FROM yoinui_friendships f
      JOIN yoinui_devices d
        ON d.device_id = CASE
          WHEN f.device_a = ${deviceId} THEN f.device_b
          ELSE f.device_a
        END
      WHERE f.device_a = ${deviceId} OR f.device_b = ${deviceId}
      ORDER BY f.created_at ASC
    `;

    return jsonResponse({
      friends: rows.map((row) => ({
        deviceId: row.device_id,
        displayName: row.display_name,
        friendCode: row.friend_code,
        pairedAt: row.paired_at,
      })),
    });
  } catch (err) {
    return errorResponse(err, 'Could not load your friends.');
  }
}

export async function POST(request) {
  try {
    const { sql, deviceId, body } = await authenticateRequest(request);
    const friendCode = normalizeFriendCode(body?.friendCode);
    if (!friendCode) {
      return jsonResponse(
        { error: 'Enter a friend code like SKY-4H8K.' },
        400,
      );
    }

    const targets = await sql`
      SELECT device_id, display_name, friend_code
      FROM yoinui_devices
      WHERE friend_code = ${friendCode}
      LIMIT 1
    `;
    const target = targets[0];
    if (!target) {
      return jsonResponse(
        { error: `No friend found with code ${friendCode}.` },
        404,
      );
    }

    let pair;
    try {
      pair = canonicalPairOrder(deviceId, target.device_id);
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    await sql`
      INSERT INTO yoinui_friendships (device_a, device_b)
      VALUES (${pair[0]}, ${pair[1]})
      ON CONFLICT (device_a, device_b) DO NOTHING
    `;

    return jsonResponse(
      {
        friend: {
          deviceId: target.device_id,
          displayName: target.display_name,
          friendCode: target.friend_code,
        },
      },
      201,
    );
  } catch (err) {
    return errorResponse(err, 'Could not pair with that friend code.');
  }
}

export async function DELETE(request) {
  try {
    const { sql, deviceId, url } = await authenticateRequest(request);
    const friendId = (url.searchParams.get('friendId') || '').trim();
    if (!friendId) {
      return jsonResponse({ error: 'friendId is required.' }, 400);
    }

    let pair;
    try {
      pair = canonicalPairOrder(deviceId, friendId);
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    await sql`
      DELETE FROM yoinui_friendships
      WHERE device_a = ${pair[0]} AND device_b = ${pair[1]}
    `;

    return jsonResponse({ removed: true, friendId });
  } catch (err) {
    return errorResponse(err, 'Could not remove that friend.');
  }
}
