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
