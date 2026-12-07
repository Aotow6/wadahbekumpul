-- Run once in the Neon SQL editor before deploying the stock API.
-- Existing physical stock can be entered by an admin; otherwise the first purchase starts tracking from zero.

CREATE TABLE IF NOT EXISTS ingredient_purchase_records (
  expense_id BIGINT PRIMARY KEY REFERENCES expenses(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
  ingredient_name_snapshot TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('gram', 'ml', 'pcs')),
  package_count INTEGER NOT NULL CHECK (package_count > 0),
  pack_size NUMERIC(12,3) NOT NULL CHECK (pack_size > 0),
  purchase_price INTEGER NOT NULL CHECK (purchase_price >= 0),
  recorded_by INTEGER NOT NULL REFERENCES staff(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_status TEXT NOT NULL DEFAULT 'ASLI'
);

CREATE INDEX IF NOT EXISTS ingredient_purchases_ingredient_time_idx
  ON ingredient_purchase_records (ingredient_id, recorded_at);

CREATE TABLE IF NOT EXISTS ingredient_opening_stocks (
  ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id),
  full_packages INTEGER NOT NULL DEFAULT 0 CHECK (full_packages >= 0),
  open_pack_remaining NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (open_pack_remaining >= 0),
  pack_size NUMERIC(12,3) NOT NULL CHECK (pack_size > 0),
  unit TEXT NOT NULL CHECK (unit IN ('gram', 'ml', 'pcs')),
  tracked_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by INTEGER NOT NULL REFERENCES staff(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ingredient_opening_stock_open_pack_lt_size
    CHECK (open_pack_remaining < pack_size)
);
