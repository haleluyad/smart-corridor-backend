// Import Express and the shared PostgreSQL connection pool.
const express = require('express');
const pool = require('../db');
const { sendSms } = require('../services/smsEthiopia');

// Create a router for sensor reading endpoints.
const router = express.Router();

// Save one sensor reading and, when needed, its related alert.
// Return all readings, with the newest reading first.
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sensor_readings ORDER BY created_at DESC'
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Error retrieving sensor readings:', error);
    return res.status(500).json({ error: 'Failed to retrieve sensor readings.' });
  }
});

// Return the most recent reading, or 404 when the table is empty.
router.get('/latest', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sensor_readings ORDER BY created_at DESC LIMIT 1'
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'No sensor readings found.' });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Error retrieving the latest sensor reading:', error);
    return res.status(500).json({ error: 'Failed to retrieve the latest sensor reading.' });
  }
});
router.post('/', async (req, res) => {
  const {
    water_level,
    water_status,
    ldr_value,
    motion_detected,
    streetlight_status,
  } = req.body || {};

  // Check that numeric fields are integers and statuses use allowed values.
  const validWaterStatuses = ['NORMAL', 'WARNING', 'DANGER'];
  const validStreetlightStatuses = ['OFF', 'DIM', 'BRIGHT'];
  const isValid =
    Number.isInteger(water_level) &&
    validWaterStatuses.includes(water_status) &&
    Number.isInteger(ldr_value) &&
    typeof motion_detected === 'boolean' &&
    validStreetlightStatuses.includes(streetlight_status);

  if (!isValid) {
    return res.status(400).json({
      error:
        'Invalid sensor reading. Provide integer water_level and ldr_value, boolean motion_detected, water_status (NORMAL, WARNING, or DANGER), and streetlight_status (OFF, DIM, or BRIGHT).',
    });
  }

  // Use one client so the reading and alert share the same transaction.
  let client;
  let pendingNotificationId = null;
  let pendingNotificationMessage = null;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    // Serialize status checks so concurrent requests follow one reading order.
    await client.query('SELECT pg_advisory_xact_lock($1)', [846210]);

    // Read the previous committed status to detect alert-state transitions.
    const previousReadingResult = await client.query(
      'SELECT water_status FROM sensor_readings ORDER BY created_at DESC, id DESC LIMIT 1'
    );
    const previousWaterStatus = previousReadingResult.rows[0]?.water_status || 'NORMAL';

    // Placeholders safely pass values into the reading insert.
    const readingQuery = `
      INSERT INTO sensor_readings
        (water_level, water_status, ldr_value, motion_detected, streetlight_status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const readingValues = [
      water_level,
      water_status,
      ldr_value,
      motion_detected,
      streetlight_status,
    ];
    const readingResult = await client.query(readingQuery, readingValues);
    const reading = readingResult.rows[0];

    let alert = null;

    // NORMAL readings need no alert; WARNING and DANGER readings do.
    if (water_status === 'WARNING' || water_status === 'DANGER') {
      const alertMessage = `Water level status is ${water_status}.`;
      const alertQuery = `
        INSERT INTO alerts (water_level, alert_level, message, created_at)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `;
      const alertValues = [water_level, water_status, alertMessage, reading.created_at];
      const alertResult = await client.query(alertQuery, alertValues);
      alert = alertResult.rows[0];
    }

    // Notify when entering an alert state or escalating WARNING to DANGER.
    const shouldCreateNotification =
      (water_status === 'WARNING' && previousWaterStatus === 'NORMAL') ||
      (water_status === 'DANGER' &&
        (previousWaterStatus === 'NORMAL' || previousWaterStatus === 'WARNING'));

    if (shouldCreateNotification) {
      const notificationQuery = `
        INSERT INTO notifications
          (sensor_reading_id, water_status, water_level, message, created_at)
        SELECT
          sr.id,
          $2::varchar(10),
          $3::integer,
          'Smart Corridor alert: Water status ' || $2::varchar(10) ||
            '; water level ' || ($3::integer)::text ||
            '; recorded at ' ||
            to_char(
              sr.created_at AT TIME ZONE 'UTC',
              'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
            ) || '.',
          sr.created_at
        FROM sensor_readings AS sr
        WHERE sr.id = $1::integer
        RETURNING id, message
      `;
      const notificationResult = await client.query(notificationQuery, [
        reading.id,
        water_status,
        water_level,
      ]);
      pendingNotificationId = notificationResult.rows[0].id;
      pendingNotificationMessage = notificationResult.rows[0].message;

      // Record a pending delivery in the same transaction as the notification.
      await client.query(
        `INSERT INTO notification_sms_deliveries (notification_id, status)
         VALUES ($1, 'pending')`,
        [pendingNotificationId]
      );
    }

    // Commit database work before contacting the external SMS provider.
    await client.query('COMMIT');

    // SMS failures must not undo saved readings, alerts, or notifications.
    if (pendingNotificationId !== null) {
      let smsResult;
      try {
        smsResult = await sendSms(pendingNotificationMessage);
      } catch (_) {
        smsResult = { status: 'failed', errorCode: 'service_error' };
      }

      try {
        await client.query(
          `UPDATE notification_sms_deliveries
              SET status = $2,
                  provider_http_status = $3,
                  provider_status = $4,
                  error_code = $5,
                  updated_at = CURRENT_TIMESTAMP
            WHERE notification_id = $1`,
          [
            pendingNotificationId,
            smsResult.status,
            smsResult.providerHttpStatus || null,
            smsResult.providerStatus || null,
            smsResult.errorCode || null,
          ]
        );
      } catch (_) {
        // Keep the already committed sensor request successful if status storage fails.
        console.error(
          `Could not save SMS delivery status for notification ${pendingNotificationId}.`
        );
      }

      if (smsResult.status === 'failed') {
        console.error(
          `SMS send failed for notification ${pendingNotificationId} (${smsResult.errorCode || 'provider_rejected'}).`
        );
      }
    }

    return res.status(201).json({
      message: 'Sensor reading saved successfully.',
      reading,
      ...(alert ? { alert } : {}),
    });
  } catch (error) {
    // Undo any insert if part of the transaction fails.
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Error rolling back sensor transaction:', rollbackError);
      }
    }
    console.error('Error saving sensor reading:', error);
    return res.status(500).json({ error: 'Failed to save sensor reading and alert.' });
  } finally {
    // Return the client to the pool whether the request succeeded or failed.
    if (client) {
      client.release();
    }
  }
});

// Export the router so the main server can mount it.
module.exports = router;

