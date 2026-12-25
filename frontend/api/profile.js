import { authenticateRequest } from '../server/auth.js';
import { errorResponse, jsonResponse, NeonDbError } from '../server/db.js';
import {
  generateFriendCode,
  normalizeDisplayName,
} from '../server/friendsLogic.js';

export async function GET(request) {
  try {
    const { deviceRow } = await authenticateRequest(request);
    return jsonResponse({
      deviceId: deviceRow.device_id,
      displayName: deviceRow.display_name,
      friendCode: deviceRow.friend_code,
    });
  } catch (err) {
    return errorResponse(err, 'Could not load your friend profile.');
  }
}

export async function POST(request) {
  try {
    const { sql, deviceId, deviceRow, body, publicKeyJwk } =
      await authenticateRequest(request, { allowUnregistered: true });

    let displayName;
    try {
      displayName = normalizeDisplayName(body?.displayName);
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    if (deviceRow) {
      const updated = await sql`
        UPDATE yoinui_devices
        SET display_name = ${displayName}, updated_at = NOW()
        WHERE device_id = ${deviceId}
        RETURNING device_id, display_name, friend_code
      `;
      const row = updated[0];
      return jsonResponse({
        deviceId: row.device_id,
        displayName: row.display_name,
        friendCode: row.friend_code,
      });
    }

    const keyJson = JSON.stringify(publicKeyJwk);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = generateFriendCode();
      try {
        const inserted = await sql`
          INSERT INTO yoinui_devices (device_id, public_key_jwk, display_name, friend_code)
          VALUES (${deviceId}, ${keyJson}::jsonb, ${displayName}, ${code})
          RETURNING device_id, display_name, friend_code
        `;
        const row = inserted[0];
        return jsonResponse(
          {
            deviceId: row.device_id,
            displayName: row.display_name,
            friendCode: row.friend_code,
          },
          201,
        );
      } catch (err) {
        if (err instanceof NeonDbError && err.code === '23505') {
          continue;
        }
        throw err;
      }
    }

    return jsonResponse(
      { error: 'Could not allocate a unique friend code. Please try again.' },
      503,
    );
  } catch (err) {
    return errorResponse(err, 'Could not save your friend profile.');
  }
}
