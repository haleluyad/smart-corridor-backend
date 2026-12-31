// Load environment variables from the project's .env file.
require('dotenv').config();

// Import Pool to manage reusable PostgreSQL connections.
const { Pool } = require('pg');

const databaseUrl = process.env.DATABASE_URL;

// Neon URLs should verify both the TLS certificate and the server hostname.
function getSecureConnectionString(connectionString) {
  const url = new URL(connectionString);
  if (url.hostname.endsWith('.neon.tech')) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

// Prefer the hosted connection string, while keeping local DB_* settings usable.
const poolConfig = databaseUrl
  ? { connectionString: getSecureConnectionString(databaseUrl) }
  : {
      user: process.env.DB_USER || 'postgres',
      host: process.env.DB_HOST || 'localhost',
      database: process.env.DB_NAME || 'smart_corridor_db',
      // Keep the password in the environment, not in this file.
      password: process.env.DB_PASSWORD,
      port: Number(process.env.DB_PORT) || 5432,
    };

// Reuse database connections through a PostgreSQL pool.
const pool = new Pool(poolConfig);

// Export the pool so other backend files can use it.
module.exports = pool;
