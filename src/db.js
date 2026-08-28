import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false }
    : undefined
});

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id BIGSERIAL PRIMARY KEY,
      wa_id TEXT UNIQUE NOT NULL,
      name TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS messages (
      id BIGSERIAL PRIMARY KEY,
      wa_message_id TEXT UNIQUE,
      wa_id TEXT NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
      message_type TEXT NOT NULL DEFAULT 'text',
      body TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS products (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      price NUMERIC(12,2) NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'XOF',
      available BOOLEAN NOT NULL DEFAULT TRUE,
      stock INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS orders (
      id BIGSERIAL PRIMARY KEY,
      wa_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      items JSONB NOT NULL DEFAULT '[]',
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'XOF',
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS messages_customer_idx
      ON messages (wa_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS orders_customer_idx
      ON orders (wa_id, created_at DESC);
  `);
}

export async function upsertCustomer(waId, name) {
  await pool.query(`
    INSERT INTO customers (wa_id, name)
    VALUES ($1, $2)
    ON CONFLICT (wa_id)
    DO UPDATE SET
      name = COALESCE(EXCLUDED.name, customers.name),
      updated_at = NOW()
  `, [waId, name || null]);
}

export async function saveMessage({
  waMessageId,
  waId,
  direction,
  type = "text",
  body
}) {
  await pool.query(`
    INSERT INTO messages
      (wa_message_id, wa_id, direction, message_type, body)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (wa_message_id) DO NOTHING
  `, [
    waMessageId || null,
    waId,
    direction,
    type,
    body || null
  ]);
}

export async function getHistory(waId, limit = 30) {
  const { rows } = await pool.query(`
    SELECT direction, body, created_at
    FROM messages
    WHERE wa_id = $1
      AND body IS NOT NULL
    ORDER BY created_at DESC
    LIMIT $2
  `, [waId, limit]);

  return rows.reverse();
}

export async function getProducts() {
  const { rows } = await pool.query(`
    SELECT id, name, description, price, currency, stock, available
    FROM products
    WHERE available = TRUE
    ORDER BY id
  `);

  return rows;
}

export async function createOrder({
  waId,
  items,
  total,
  currency,
  notes
}) {
  const { rows } = await pool.query(`
    INSERT INTO orders
      (wa_id, items, total, currency, notes)
    VALUES ($1, $2::jsonb, $3, $4, $5)
    RETURNING *
  `, [
    waId,
    JSON.stringify(items || []),
    total || 0,
    currency || "XOF",
    notes || null
  ]);

  return rows[0];
}

export async function getOrders(limit = 100) {
  const { rows } = await pool.query(`
    SELECT *
    FROM orders
    ORDER BY created_at DESC
    LIMIT $1
  `, [limit]);

  return rows;
}

export async function getCustomers(limit = 100) {
  const { rows } = await pool.query(`
    SELECT *
    FROM customers
    ORDER BY updated_at DESC
    LIMIT $1
  `, [limit]);

  return rows;
}
