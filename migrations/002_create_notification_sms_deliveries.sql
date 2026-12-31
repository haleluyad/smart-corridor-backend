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
