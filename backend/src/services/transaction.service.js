const pool = require('../db/pool');
const inventoryService = require('./inventory.service');

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function stockMessage(shortages) {
  const fmt = (n) => Number(n.toFixed(2)).toLocaleString('id-ID');
  const detail = shortages
    .slice(0, 3)
    .map((s) => `${s.name} (butuh ${fmt(s.needed)} ${s.unit}, tersedia ${fmt(s.available)} ${s.unit})`)
    .join('; ');
  const more = shortages.length > 3 ? `; dan ${shortages.length - 3} bahan lain` : '';
  return `Stok tidak cukup: ${detail}${more}`;
}

function hideCosts(user, data) {
  if (user.role === 'admin') return data;
  const { hpp, gross_profit, hpp_incomplete, ...rest } = data;
  return rest;
}

async function create(user, input) {
  const { payment_method, occurred_at = null, note = null, items } = input;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const shiftRes = await client.query(
      'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
      [user.id]
    );
    if (!shiftRes.rows[0]) throw fail(409, 'Mulai shift dulu sebelum mencatat transaksi');
    const shiftId = shiftRes.rows[0].id;

    const menuIds = [...new Set(items.map((i) => i.menu_id))];
    const addonIds = [...new Set(items.flatMap((i) => i.addons.map((a) => a.addon_id)))];

    const menuRes = await client.query(
      'SELECT id, price FROM menus WHERE id = ANY($1) AND is_active = TRUE',
      [menuIds]
    );
    const menus = new Map(menuRes.rows.map((r) => [r.id, r]));
    if (menus.size !== menuIds.length) throw fail(400, 'Ada menu yang tidak ditemukan atau tidak aktif');

    const addonRes = await client.query(
      'SELECT id, price FROM addons WHERE id = ANY($1) AND is_active = TRUE',
      [addonIds]
    );
    const addons = new Map(addonRes.rows.map((r) => [r.id, r]));
    if (addons.size !== addonIds.length) throw fail(400, 'Ada tambahan yang tidak ditemukan atau tidak aktif');

    const recipeRes = await client.query(
      `SELECT r.menu_id, r.addon_id, r.ingredient_id, r.qty, i.unit_price
       FROM recipe_items r
       JOIN ingredients i ON i.id = r.ingredient_id
       WHERE r.menu_id = ANY($1) OR r.addon_id = ANY($2)`,
      [menuIds, addonIds]
    );
    const menuRecipes = new Map();
    const addonRecipes = new Map();
    for (const r of recipeRes.rows) {
      const map = r.menu_id ? menuRecipes : addonRecipes;
      const key = r.menu_id || r.addon_id;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }

    // Hitung kebutuhan bahan tiap baris (dipakai untuk cek stok dan pencatatan pemakaian)
    const plans = items.map((item) => {
      const usages = [];
      let incomplete = false;

      const mRecipe = menuRecipes.get(item.menu_id) || [];
      if (mRecipe.length === 0) incomplete = true;
      for (const r of mRecipe) {
        if (r.unit_price === null) { incomplete = true; continue; }
        usages.push({
          ingredient_id: r.ingredient_id,
          addon_id: null,
          qty_used: Number(r.qty) * item.qty,
          unit_price: Number(r.unit_price),
        });
      }

      for (const a of item.addons) {
        const aRecipe = addonRecipes.get(a.addon_id) || [];
        if (aRecipe.length === 0) incomplete = true;
        for (const r of aRecipe) {
          if (r.unit_price === null) { incomplete = true; continue; }
          usages.push({
            ingredient_id: r.ingredient_id,
            addon_id: a.addon_id,
            qty_used: Number(r.qty) * a.qty,
            unit_price: Number(r.unit_price),
          });
        }
      }
      return { item, usages, incomplete };
    });

    await client.query("SELECT pg_advisory_xact_lock(hashtext('transaction_code'))");

    // Cek stok setelah lock, supaya dua transaksi bersamaan tidak sama-sama lolos.
    // Bahan yang belum dilacak stoknya tidak dibatasi.
    const required = new Map();
    for (const plan of plans) {
      for (const u of plan.usages) {
        required.set(u.ingredient_id, (required.get(u.ingredient_id) || 0) + u.qty_used);
      }
    }
    const shortages = await inventoryService.findShortages(client, required);
    if (shortages.length) throw fail(409, stockMessage(shortages));
    const dayRes = await client.query(
      "SELECT to_char(now() AT TIME ZONE 'Asia/Makassar', 'YYYYMMDD') AS d"
    );
    const day = dayRes.rows[0].d;
    const cntRes = await client.query(
      'SELECT COUNT(*)::int AS n FROM transactions WHERE code LIKE $1',
      [`WB-${day}-%`]
    );
    const code = `WB-${day}-${String(cntRes.rows[0].n + 1).padStart(3, '0')}`;

    const trxRes = await client.query(
      `INSERT INTO transactions (code, staff_id, shift_id, payment_method, occurred_at, note)
       VALUES ($1, $2, $3, $4, COALESCE($5, now()), $6)
       RETURNING id`,
      [code, user.id, shiftId, payment_method, occurred_at, note || null]
    );
    const trxId = trxRes.rows[0].id;

    for (let idx = 0; idx < plans.length; idx++) {
      const { item, usages, incomplete } = plans[idx];
      const itemRes = await client.query(
        `INSERT INTO transaction_items
           (transaction_id, line_no, menu_id, qty, unit_price, note, hpp_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          trxId, idx + 1, item.menu_id, item.qty,
          menus.get(item.menu_id).price, item.note || null,
          incomplete ? 'TIDAK_LENGKAP' : 'LENGKAP',
        ]
      );
      const itemId = itemRes.rows[0].id;

      for (const a of item.addons) {
        await client.query(
          `INSERT INTO transaction_item_addons (transaction_item_id, addon_id, qty, unit_price)
           VALUES ($1, $2, $3, $4)`,
          [itemId, a.addon_id, a.qty, addons.get(a.addon_id).price]
        );
      }

      for (const u of usages) {
        await client.query(
          `INSERT INTO transaction_usages
             (transaction_item_id, ingredient_id, addon_id, qty_used, unit_price)
           VALUES ($1, $2, $3, $4, $5)`,
          [itemId, u.ingredient_id, u.addon_id, u.qty_used, u.unit_price]
        );
      }
    }

    const totalRes = await client.query(
      `SELECT transaction_id AS id, code, occurred_at, status, payment_method,
              total_amount, cups, hpp, gross_profit, hpp_incomplete
       FROM v_transaction_totals WHERE transaction_id = $1`,
      [trxId]
    );
    await client.query('COMMIT');

    const t = totalRes.rows[0];
    return hideCosts(user, { ...t, hpp: Number(t.hpp), gross_profit: Number(t.gross_profit) });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function list(user, { date = null, status = null }) {
  const staffId = user.role === 'admin' ? null : user.id;
  const { rows } = await pool.query(
    `SELECT v.transaction_id AS id, v.code, v.occurred_at, v.status, v.payment_method,
            v.total_amount, v.cups, v.staff_id, s.name AS staff_name,
            t.cancel_reason, t.canceled_at, cb.name AS canceled_by_name,
            (SELECT string_agg(
                      ti.qty::text || '× ' || m.name || COALESCE(' (' || ad.txt || ')', ''),
                      ', ' ORDER BY ti.line_no)
               FROM transaction_items ti
               JOIN menus m ON m.id = ti.menu_id
               LEFT JOIN LATERAL (
                 SELECT string_agg(a.name || CASE WHEN x.qty > 1 THEN ' ×' || x.qty::text ELSE '' END,
                                   ', ' ORDER BY a.name) AS txt
                 FROM transaction_item_addons x
                 JOIN addons a ON a.id = x.addon_id
                 WHERE x.transaction_item_id = ti.id
               ) ad ON TRUE
              WHERE ti.transaction_id = v.transaction_id) AS items_summary
     FROM v_transaction_totals v
     JOIN transactions t ON t.id = v.transaction_id
     JOIN staff s ON s.id = v.staff_id
     LEFT JOIN staff cb ON cb.id = t.canceled_by
     WHERE (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date
             = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
       AND ($2::int IS NULL OR v.staff_id = $2)
       AND ($3::text IS NULL OR v.status = $3)
     ORDER BY v.occurred_at DESC`,
    [date, staffId, status]
  );
  return rows;
}

async function detail(user, id) {
  const head = await pool.query(
    `SELECT v.transaction_id AS id, v.code, v.occurred_at, v.status, v.payment_method,
            v.total_amount, v.cups, v.hpp, v.gross_profit, v.hpp_incomplete,
            v.staff_id, s.name AS staff_name,
            t.cancel_reason, t.canceled_at, cb.name AS canceled_by_name, t.note
     FROM v_transaction_totals v
     JOIN transactions t ON t.id = v.transaction_id
     JOIN staff s ON s.id = v.staff_id
     LEFT JOIN staff cb ON cb.id = t.canceled_by
     WHERE v.transaction_id = $1`,
    [id]
  );
  const trx = head.rows[0];
  if (!trx || (user.role !== 'admin' && trx.staff_id !== user.id)) return null;

  const items = await pool.query(
    `SELECT ti.line_no, ti.menu_id, m.name AS menu_name, ti.qty, ti.unit_price, ti.note,
            COALESCE(
              json_agg(json_build_object(
                'addon_id', a.addon_id, 'name', ad.name, 'qty', a.qty, 'unit_price', a.unit_price
              )) FILTER (WHERE a.addon_id IS NOT NULL), '[]'
            ) AS addons
     FROM transaction_items ti
     JOIN menus m ON m.id = ti.menu_id
     LEFT JOIN transaction_item_addons a ON a.transaction_item_id = ti.id
     LEFT JOIN addons ad ON ad.id = a.addon_id
     WHERE ti.transaction_id = $1
     GROUP BY ti.id, m.name
     ORDER BY ti.line_no`,
    [id]
  );

  return hideCosts(user, {
    ...trx,
    hpp: Number(trx.hpp),
    gross_profit: Number(trx.gross_profit),
    items: items.rows,
  });
}

async function cancel(user, id, reason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'SELECT id, staff_id, shift_id, status FROM transactions WHERE id = $1 FOR UPDATE',
      [id]
    );
    const t = rows[0];
    if (!t) throw fail(404, 'Transaksi tidak ditemukan');
    if (t.status === 'BATAL') throw fail(409, 'Transaksi sudah dibatalkan');

    if (user.role !== 'admin') {
      if (t.staff_id !== user.id) throw fail(403, 'Hanya bisa membatalkan transaksi sendiri');
      const sh = await client.query(
        'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
        [user.id]
      );
      if (!sh.rows[0] || sh.rows[0].id !== t.shift_id) {
        throw fail(403, 'Hanya bisa membatalkan transaksi dari shift yang sedang berjalan');
      }
    }

    await client.query(
      `UPDATE transactions
       SET status = 'BATAL', cancel_reason = $2, canceled_by = $3, canceled_at = now()
       WHERE id = $1`,
      [id, reason, user.id]
    );
    await client.query('COMMIT');
    return { id, status: 'BATAL', cancel_reason: reason };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { create, list, detail, cancel };