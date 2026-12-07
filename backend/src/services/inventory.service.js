const pool = require('../db/pool');
const { fail } = require('../utils/http');

const EPSILON = 0.000001;

function calculateStock(opening, purchases, usedQuantity) {
  const batches = [];
  const openingPackSize = Number(opening.pack_size);
  const openPackRemaining = Number(opening.open_pack_remaining);

  if (openPackRemaining > EPSILON) {
    batches.push({
      type: 'opening-open',
      package_count: 1,
      pack_size: openingPackSize,
      quantity: openPackRemaining,
    });
  }
  if (Number(opening.full_packages) > 0) {
    batches.push({
      type: 'full',
      package_count: Number(opening.full_packages),
      pack_size: openingPackSize,
    });
  }
  for (const purchase of purchases) {
    batches.push({
      type: 'full',
      package_count: Number(purchase.package_count),
      pack_size: Number(purchase.pack_size),
    });
  }

  let consumptionLeft = Math.max(0, Number(usedQuantity) || 0);
  let unopenedPackages = 0;
  let emptyPackages = 0;
  let openPackage = null;
  const initialQuantity = batches.reduce(
    (sum, batch) => sum + (batch.quantity ?? batch.package_count * batch.pack_size),
    0
  );

  for (const batch of batches) {
    const batchQuantity = batch.quantity ?? batch.package_count * batch.pack_size;
    const consumed = Math.min(consumptionLeft, batchQuantity);
    consumptionLeft = Math.max(0, consumptionLeft - consumed);

    if (batch.type === 'opening-open') {
      const remaining = batchQuantity - consumed;
      if (remaining <= EPSILON) {
        emptyPackages += 1;
      } else {
        openPackage = {
          size: batch.pack_size,
          used: batch.pack_size - remaining,
          remaining,
        };
      }
      continue;
    }

    const fullyEmptied = Math.min(
      batch.package_count,
      Math.floor((consumed + EPSILON) / batch.pack_size)
    );
    const usedInOpenPackage = Math.max(0, consumed - fullyEmptied * batch.pack_size);
    emptyPackages += fullyEmptied;
    if (usedInOpenPackage > EPSILON) {
      unopenedPackages += Math.max(0, batch.package_count - fullyEmptied - 1);
      openPackage = {
        size: batch.pack_size,
        used: usedInOpenPackage,
        remaining: Math.max(0, batch.pack_size - usedInOpenPackage),
      };
    } else {
      unopenedPackages += batch.package_count - fullyEmptied;
      if (consumed > EPSILON) openPackage = null;
    }
  }

  const availableQuantity = initialQuantity - (Number(usedQuantity) || 0);
  return {
    stock_quantity: availableQuantity,
    stock_deficit: Math.max(0, -availableQuantity),
    unopened_packages: unopenedPackages,
    empty_packages: emptyPackages,
    open_package_size: openPackage?.size ?? null,
    open_package_used: openPackage?.used ?? null,
    open_package_remaining: openPackage?.remaining ?? null,
  };
}

async function list(db = pool) {
  const { rows: ingredients } = await db.query(
    `WITH first_purchases AS (
       SELECT DISTINCT ON (p.ingredient_id)
              p.ingredient_id, p.recorded_at, p.pack_size, p.unit
       FROM ingredient_purchase_records p
       JOIN expenses e ON e.id = p.expense_id AND e.status = 'AKTIF'
       ORDER BY p.ingredient_id, p.recorded_at, p.expense_id
     )
     SELECT i.id, i.name, i.unit, i.pack_size AS current_pack_size,
            o.full_packages, o.open_pack_remaining, o.pack_size AS opening_pack_size,
            o.unit AS opening_unit, o.tracked_from,
            fp.recorded_at AS first_purchase_at, fp.pack_size AS first_purchase_pack_size,
            fp.unit AS first_purchase_unit
     FROM ingredients i
     LEFT JOIN ingredient_opening_stocks o ON o.ingredient_id = i.id
     LEFT JOIN first_purchases fp ON fp.ingredient_id = i.id
     WHERE i.is_active = TRUE
     ORDER BY i.name`
  );
  const { rows: purchases } = await db.query(
    `SELECT p.ingredient_id, p.package_count, p.pack_size, p.recorded_at
     FROM ingredient_purchase_records p
     JOIN expenses e ON e.id = p.expense_id AND e.status = 'AKTIF'
     ORDER BY p.recorded_at, p.expense_id`
  );
  const { rows: usageRows } = await db.query(
    `WITH first_purchases AS (
       SELECT DISTINCT ON (p.ingredient_id) p.ingredient_id, p.recorded_at
       FROM ingredient_purchase_records p
       JOIN expenses e ON e.id = p.expense_id AND e.status = 'AKTIF'
       ORDER BY p.ingredient_id, p.recorded_at, p.expense_id
     ),
     tracking_starts AS (
       SELECT i.id AS ingredient_id, COALESCE(o.tracked_from, fp.recorded_at) AS tracked_from
       FROM ingredients i
       LEFT JOIN ingredient_opening_stocks o ON o.ingredient_id = i.id
       LEFT JOIN first_purchases fp ON fp.ingredient_id = i.id
     )
     SELECT u.ingredient_id, SUM(u.qty_used)::numeric AS qty_used
     FROM transaction_usages u
     JOIN transaction_items ti ON ti.id = u.transaction_item_id
     JOIN transactions t ON t.id = ti.transaction_id
     JOIN tracking_starts ts ON ts.ingredient_id = u.ingredient_id
     WHERE t.status = 'SELESAI'
       AND ts.tracked_from IS NOT NULL
       AND t.occurred_at >= ts.tracked_from
     GROUP BY u.ingredient_id`
  );

  const purchasesByIngredient = new Map();
  for (const purchase of purchases) {
    const list = purchasesByIngredient.get(purchase.ingredient_id) || [];
    list.push(purchase);
    purchasesByIngredient.set(purchase.ingredient_id, list);
  }
  const usageByIngredient = new Map(
    usageRows.map((row) => [row.ingredient_id, Number(row.qty_used)])
  );

  return ingredients.map((ingredient) => {
    const ingredientPurchases = purchasesByIngredient.get(ingredient.id) || [];
    const trackedFrom = ingredient.tracked_from || ingredient.first_purchase_at;
    const common = {
      ingredient_id: ingredient.id,
      name: ingredient.name,
      unit: ingredient.unit,
      current_pack_size: ingredient.current_pack_size === null
        ? null
        : Number(ingredient.current_pack_size),
      tracked_from: trackedFrom,
    };
    if (!trackedFrom) {
      return {
        ...common,
        tracking_status: 'SALDO_AWAL_DIBUTUHKAN',
        opening_stock: null,
      };
    }

    const packSize = ingredient.opening_pack_size ?? ingredient.first_purchase_pack_size;
    const unit = ingredient.opening_unit || ingredient.first_purchase_unit;
    const trackedFromTime = new Date(trackedFrom).getTime();
    const result = calculateStock(
      {
        full_packages: ingredient.full_packages ?? 0,
        open_pack_remaining: ingredient.open_pack_remaining ?? 0,
        pack_size: packSize,
      },
      ingredientPurchases.filter(
        (purchase) => new Date(purchase.recorded_at).getTime() >= trackedFromTime
      ),
      usageByIngredient.get(ingredient.id) || 0
    );
    return {
      ...common,
      ...result,
      tracking_status: 'TERCATAT',
      pack_size: Number(packSize),
      unit,
      opening_stock: {
        full_packages: Number(ingredient.full_packages ?? 0),
        open_pack_remaining: Number(ingredient.open_pack_remaining ?? 0),
        pack_size: Number(packSize),
        unit,
      },
    };
  });
}

async function setOpeningStock(user, ingredientId, data) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, unit, is_active FROM ingredients WHERE id = $1 FOR UPDATE',
      [ingredientId]
    );
    const ingredient = rows[0];
    if (!ingredient || !ingredient.is_active) throw fail(404, 'Bahan aktif tidak ditemukan');
    if (ingredient.unit !== data.unit) {
      throw fail(409, `Satuan bahan ini adalah ${ingredient.unit}`);
    }
    if (data.open_pack_remaining >= data.pack_size) {
      throw fail(400, 'Sisa isi kemasan terbuka harus lebih kecil dari isi satu kemasan');
    }

    const { rows: updated } = await client.query(
      `INSERT INTO ingredient_opening_stocks
         (ingredient_id, full_packages, open_pack_remaining, pack_size, unit, tracked_from, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, now(), $6, now())
       ON CONFLICT (ingredient_id) DO UPDATE
       SET full_packages = EXCLUDED.full_packages,
           open_pack_remaining = EXCLUDED.open_pack_remaining,
           pack_size = EXCLUDED.pack_size,
           unit = EXCLUDED.unit,
           tracked_from = now(),
           updated_by = EXCLUDED.updated_by,
           updated_at = now()
       RETURNING ingredient_id, full_packages, open_pack_remaining, pack_size, unit, tracked_from`,
      [ingredientId, data.full_packages, data.open_pack_remaining, data.pack_size, data.unit, user.id]
    );
    await client.query('COMMIT');
    return updated[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Ketersediaan untuk kasir: stok terlacak + kebutuhan bahan per menu/tambahan.
// Menu atau tambahan tanpa bahan terlacak tidak dimuat (dianggap tanpa batas stok).
async function availability() {
  const stockRows = await list();
  const tracked = stockRows.filter((row) => row.tracking_status === 'TERCATAT');
  const trackedIds = new Set(tracked.map((row) => row.ingredient_id));

  const { rows: recipes } = await pool.query(
    `SELECT r.menu_id, r.addon_id, r.ingredient_id, r.qty
     FROM recipe_items r
     LEFT JOIN menus m ON m.id = r.menu_id
     LEFT JOIN addons a ON a.id = r.addon_id
     WHERE (m.id IS NOT NULL AND m.is_active = TRUE)
        OR (a.id IS NOT NULL AND a.is_active = TRUE)`
  );
  const menus = new Map();
  const addons = new Map();
  for (const r of recipes) {
    if (!trackedIds.has(r.ingredient_id)) continue;
    const target = r.menu_id ? menus : addons;
    const key = r.menu_id || r.addon_id;
    if (!target.has(key)) target.set(key, []);
    target.get(key).push({ ingredient_id: r.ingredient_id, qty: Number(r.qty) });
  }

  return {
    stock: tracked.map((row) => ({
      ingredient_id: row.ingredient_id,
      name: row.name,
      unit: row.unit,
      quantity: Number(row.stock_quantity),
    })),
    menus: [...menus].map(([menu_id, requires]) => ({ menu_id, requires })),
    addons: [...addons].map(([addon_id, requires]) => ({ addon_id, requires })),
  };
}

// required: Map(ingredient_id -> jumlah dibutuhkan). Mengembalikan bahan terlacak yang stoknya kurang.
async function findShortages(db, required) {
  if (!required.size) return [];
  const rows = await list(db);
  const shortages = [];
  for (const row of rows) {
    if (row.tracking_status !== 'TERCATAT') continue;
    const needed = required.get(row.ingredient_id);
    if (!needed) continue;
    const available = Number(row.stock_quantity);
    if (needed > available + EPSILON) {
      shortages.push({ name: row.name, unit: row.unit, needed, available: Math.max(0, available) });
    }
  }
  return shortages;
}

module.exports = { list, setOpeningStock, availability, findShortages };
