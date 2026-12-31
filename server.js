// Import Express to create the web server.
const express = require('express');
// Import CORS middleware to allow cross-origin API requests.
const cors = require('cors');
// Import the sensor and alert API routers.
const sensorRoutes = require('./routes/sensorRoutes');
const alertsRoutes = require('./routes/alertsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');

// Create the Express application.
const app = express();

// Parse incoming JSON request bodies.
app.use(express.json());
// Enable CORS before registering the API routes.
app.use(cors());

// Make sensor and alert endpoints available under their API paths.
app.use('/api/sensors', sensorRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/notifications', notificationsRoutes);

// Respond to requests at the home route.
app.get('/', (req, res) => {
  res.send('Smart Corridor Backend is running!');
});

// Start the server on the configured port, or 5000 by default.
const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Corridor Backend is running on port ${PORT}`);
});
