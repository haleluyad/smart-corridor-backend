CREATE TABLE public.sensor_readings (
  id SERIAL PRIMARY KEY,
  water_level INTEGER NOT NULL,
  water_status VARCHAR(20) NOT NULL,
  ldr_value INTEGER NOT NULL,
  motion_detected BOOLEAN NOT NULL,
  streetlight_status VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE public.alerts (
  id SERIAL PRIMARY KEY,
  water_level INTEGER NOT NULL,
  alert_level VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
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
-- Keep provider delivery state separate from the existing notification history.
CREATE TABLE IF NOT EXISTS notification_sms_deliveries (
  id SERIAL PRIMARY KEY,
  notification_id INTEGER NOT NULL UNIQUE
    REFERENCES notifications(id),
  status VARCHAR(10) NOT NULL
    CHECK (status IN ('pending', 'accepted', 'failed', 'delivered')),
  provider_http_status INTEGER,
  provider_status TEXT,
  error_code VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
