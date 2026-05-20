const { Pool } = require('pg');
require('dotenv').config();

// Pool for administrative/schema querying tasks (requires higher privileges to read information_schema sometimes, though standard user usually can)
// We use the primary user for metadata and telemetry logging
const adminPool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
  max: 10, // Max number of connections in the pool
  idleTimeoutMillis: 30000,
});

// Pool for executing user-generated queries (Strictly Read-Only)
const readOnlyPool = new Pool({
  user: process.env.READONLY_DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.READONLY_DB_PASSWORD,
  port: process.env.DB_PORT,
  max: 20, // Can handle more concurrent read queries
  idleTimeoutMillis: 30000,
});

// Basic connection test
adminPool.on('error', (err) => {
  console.error('Unexpected error on idle admin client', err);
  process.exit(-1);
});

readOnlyPool.on('error', (err) => {
  console.error('Unexpected error on idle read-only client', err);
  process.exit(-1);
});

module.exports = {
  adminPool,
  readOnlyPool,
};
