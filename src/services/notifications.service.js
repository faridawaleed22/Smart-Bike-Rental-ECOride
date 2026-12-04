const pool = require("../config/db");

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// List all notifications of one rider, newest first
async function listForRider(riderID) {
  const { rows } = await pool.query(
    `SELECT notificationID, riderID, rentalID, message, notificationType
     FROM notifications
     WHERE riderID = $1
     ORDER BY notificationID DESC`,
    [riderID]
  );
  return rows;
}

// Get one notification, only if it belongs to this rider
async function getForRider(notificationID, riderID) {
  const id = Number(notificationID);
  if (!Number.isInteger(id)) throw httpError(400, "Invalid notification id");

  const { rows } = await pool.query(
    `SELECT notificationID, riderID, rentalID, message, notificationType
     FROM notifications
     WHERE notificationID = $1 AND riderID = $2`,
    [id, riderID]
  );
  if (!rows[0]) throw httpError(404, "Notification not found");
  return rows[0];
}

// Called by other modules (unlock, return, payment).
// Pass a transaction client as the second argument when inside BEGIN/COMMIT.
async function createNotification(
  { riderID, rentalID = null, message, notificationType },
  executor = pool
) {
  if (!riderID || !message || !notificationType) {
    throw httpError(400, "riderID, message and notificationType are required");
  }
  if (notificationType.length > 30) {
    throw httpError(400, "notificationType is too long (max 30)");
  }

  try {
    const { rows } = await executor.query(
      `INSERT INTO notifications (riderID, rentalID, message, notificationType)
       VALUES ($1, $2, $3, $4)
       RETURNING notificationID, riderID, rentalID, message, notificationType`,
      [riderID, rentalID, message, notificationType]
    );
    return rows[0];
  } catch (err) {
    if (err.code === "23503") throw httpError(404, "Rider or rental not found");
    throw err;
  }
}

module.exports = { listForRider, getForRider, createNotification };