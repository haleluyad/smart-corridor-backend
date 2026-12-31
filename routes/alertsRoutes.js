// Import Express and the shared PostgreSQL connection pool.
const express = require('express');
const pool = require('../db');

// Create a router for alert endpoints.
const router = express.Router();

// Return all alerts, with the newest alerts first.
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM alerts ORDER BY created_at DESC'
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Error retrieving alerts:', error);
    return res.status(500).json({ error: 'Failed to retrieve alerts.' });
  }
});

// Export the router so the main server can mount it.
module.exports = router;
