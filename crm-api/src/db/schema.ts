import type { Pool, PoolClient } from "pg";

type Queryable = Pool | PoolClient;

export const ensureSchema = async (db: Queryable) => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'seller')),
      nickname TEXT,
      avatar_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS pipeline_stages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      position INTEGER NOT NULL,
      probability INTEGER NOT NULL CHECK (probability >= 0 AND probability <= 100),
      is_won BOOLEAN NOT NULL DEFAULT FALSE,
      is_lost BOOLEAN NOT NULL DEFAULT FALSE,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      amount NUMERIC(12,2) NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Em andamento', 'Fechada', 'Perdida')),
      date TIMESTAMPTZ NOT NULL,
      stage_id TEXT REFERENCES pipeline_stages(id) ON DELETE SET NULL,
      expected_close_date TIMESTAMPTZ,
      probability INTEGER CHECK (probability >= 0 AND probability <= 100),
      items TEXT[] NOT NULL DEFAULT '{}'
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      date TIMESTAMPTZ NOT NULL,
      notes TEXT
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS proposals (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Rascunho', 'Enviada', 'Aprovada', 'Recusada')),
      valid_until TIMESTAMPTZ,
      discount NUMERIC(12,2) NOT NULL DEFAULT 0,
      margin NUMERIC(5,2) NOT NULL DEFAULT 0,
      subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS customer_notes (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      note TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS goals (
      month TEXT PRIMARY KEY,
      revenue_target NUMERIC(12,2) NOT NULL DEFAULT 0,
      sales_target INTEGER NOT NULL DEFAULT 0,
      customers_target INTEGER NOT NULL DEFAULT 0,
      visits_target INTEGER NOT NULL DEFAULT 0
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS seller_goals (
      month TEXT NOT NULL,
      seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      revenue_target NUMERIC(12,2) NOT NULL DEFAULT 0,
      sales_target INTEGER NOT NULL DEFAULT 0,
      customers_target INTEGER NOT NULL DEFAULT 0,
      visits_target INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (month, seller_id)
    );
  `);

  await db.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS owner_id TEXT;`);
  await db.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS seller_id TEXT;`);
  await db.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS stage_id TEXT;`);
  await db.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS expected_close_date TIMESTAMPTZ;`);
  await db.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS probability INTEGER;`);
  await db.query(`ALTER TABLE activities ADD COLUMN IF NOT EXISTS seller_id TEXT;`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname TEXT;`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;`);

  await db.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'sales_stage_id_fkey'
      ) THEN
        ALTER TABLE sales
        ADD CONSTRAINT sales_stage_id_fkey
        FOREIGN KEY (stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;
      END IF;
    END $$;
  `);

  await db.query(`
    INSERT INTO pipeline_stages (id, name, position, probability, is_won, is_lost, active)
    VALUES
      ('stg-qualificacao', 'Qualificacao', 1, 20, FALSE, FALSE, TRUE),
      ('stg-proposta', 'Proposta enviada', 2, 45, FALSE, FALSE, TRUE),
      ('stg-negociacao', 'Negociacao', 3, 70, FALSE, FALSE, TRUE),
      ('stg-fechada', 'Fechada (ganha)', 4, 100, TRUE, FALSE, TRUE),
      ('stg-perdida', 'Perdida', 5, 0, FALSE, TRUE, TRUE)
    ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name,
          position = EXCLUDED.position,
          probability = EXCLUDED.probability,
          is_won = EXCLUDED.is_won,
          is_lost = EXCLUDED.is_lost;
  `);

  await db.query(`
    UPDATE sales
    SET
      stage_id = CASE
        WHEN status = 'Fechada' THEN 'stg-fechada'
        WHEN status = 'Perdida' THEN 'stg-perdida'
        ELSE 'stg-qualificacao'
      END,
      probability = CASE
        WHEN status = 'Fechada' THEN 100
        WHEN status = 'Perdida' THEN 0
        ELSE 20
      END,
      expected_close_date = COALESCE(expected_close_date, date + INTERVAL '15 day')
    WHERE stage_id IS NULL OR probability IS NULL OR expected_close_date IS NULL;
  `);

  await db.query(`CREATE INDEX IF NOT EXISTS idx_customers_owner_id ON customers(owner_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sales_seller_id ON sales(seller_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON sales(customer_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_sales_stage_id ON sales(stage_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_activities_seller_id ON activities(seller_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_proposals_customer_id ON proposals(customer_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_proposals_seller_id ON proposals(seller_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_customer_notes_customer_id ON customer_notes(customer_id);`);
  await db.query(`CREATE INDEX IF NOT EXISTS idx_seller_goals_seller_id ON seller_goals(seller_id);`);
};
