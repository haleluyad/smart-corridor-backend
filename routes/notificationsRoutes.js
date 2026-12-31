// Import Express and the shared PostgreSQL connection pool.
const express = require('express');
const pool = require('../db');

// Create a router for simulated notification history.
const router = express.Router();

// Return notifications with the newest entries first.
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notifications ORDER BY created_at DESC, id DESC'
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Error retrieving notifications:', error);
    return res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
});

// Export the router so the main server can mount it.
module.exports = router;
