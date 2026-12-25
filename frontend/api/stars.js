import { authenticateRequest } from '../server/auth.js';
import { errorResponse, jsonResponse } from '../server/db.js';
import {
  validateDateKey,
  validateMonthKey,
  validateShareStarPayload,
} from '../server/friendsLogic.js';

export async function GET(request) {
  try {
    const { sql, deviceId, url } = await authenticateRequest(request);

    let monthKey;
    try {
      monthKey = validateMonthKey(url.searchParams.get('month'));
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    const [friendStarRows, ownRows] = await Promise.all([
      sql`
        SELECT
          s.device_id,
          d.display_name,
          d.friend_code,
          s.date_key,
          s.month_key,
          s.day,
          s.seed,
          s.thread_id,
          s.text,
          s.stitched_time,
          s.sketch_json,
          s.updated_at
        FROM yoinui_shared_stars s
        JOIN yoinui_devices d
          ON d.device_id = s.device_id
        JOIN yoinui_friendships f
          ON (
            (f.device_a = ${deviceId} AND f.device_b = s.device_id)
            OR (f.device_b = ${deviceId} AND f.device_a = s.device_id)
          )
        WHERE s.month_key = ${monthKey}
        ORDER BY s.day ASC, s.updated_at ASC
      `,
      sql`
        SELECT date_key
        FROM yoinui_shared_stars
        WHERE device_id = ${deviceId} AND month_key = ${monthKey}
      `,
    ]);

    return jsonResponse({
      monthKey,
      stars: friendStarRows.map((row) => {
        let sketch = null;
        if (row.sketch_json) {
          if (typeof row.sketch_json === 'string') {
            try {
              sketch = JSON.parse(row.sketch_json);
            } catch {
              sketch = null;
            }
          } else if (typeof row.sketch_json === 'object') {
            sketch = row.sketch_json;
          }
        }
        return {
          deviceId: row.device_id,
          displayName: row.display_name,
          friendCode: row.friend_code,
          dateKey: row.date_key,
          monthKey: row.month_key,
          day: row.day,
          seed: row.seed,
          threadId: row.thread_id,
          text: row.text,
          stitchedTime: row.stitched_time,
          sketch,
          updatedAt: row.updated_at,
        };
      }),
      ownSharedDates: ownRows.map((row) => row.date_key),
    });
  } catch (err) {
    return errorResponse(err, "Could not load friends' stars.");
  }
}

export async function POST(request) {
  try {
    const { sql, deviceId, body } = await authenticateRequest(request);

    let payload;
    try {
      payload = validateShareStarPayload(body);
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    const sketchJson = payload.sketch ? JSON.stringify(payload.sketch) : null;

    await sql`
      INSERT INTO yoinui_shared_stars (
        device_id,
        date_key,
        month_key,
        day,
        seed,
        thread_id,
        text,
        stitched_time,
        sketch_json,
        updated_at
      )
      VALUES (
        ${deviceId},
        ${payload.dateKey},
        ${payload.monthKey},
        ${payload.day},
        ${payload.seed},
        ${payload.threadId},
        ${payload.text},
        ${payload.stitchedTime},
        ${sketchJson}::jsonb,
        NOW()
      )
      ON CONFLICT (device_id, date_key) DO UPDATE SET
        seed = EXCLUDED.seed,
        thread_id = EXCLUDED.thread_id,
        text = EXCLUDED.text,
        stitched_time = EXCLUDED.stitched_time,
        sketch_json = EXCLUDED.sketch_json,
        updated_at = NOW()
    `;

    return jsonResponse({ shared: true, dateKey: payload.dateKey });
  } catch (err) {
    return errorResponse(err, 'Could not share today’s star.');
  }
}

export async function DELETE(request) {
  try {
    const { sql, deviceId, url } = await authenticateRequest(request);

    let dateKey;
    try {
      dateKey = validateDateKey(url.searchParams.get('dateKey'));
    } catch (err) {
      return jsonResponse({ error: err.message }, 400);
    }

    await sql`
      DELETE FROM yoinui_shared_stars
      WHERE device_id = ${deviceId} AND date_key = ${dateKey}
    `;

    return jsonResponse({ shared: false, dateKey });
  } catch (err) {
    return errorResponse(err, 'Could not unshare that star.');
  }
}
