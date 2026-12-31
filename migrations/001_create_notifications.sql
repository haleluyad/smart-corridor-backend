-- Add notification history without changing existing tables.
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  sensor_reading_id INTEGER NOT NULL UNIQUE
    REFERENCES sensor_readings(id),
  water_status VARCHAR(10) NOT NULL
    CHECK (water_status IN ('WARNING', 'DANGER')),
  water_level INTEGER NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
