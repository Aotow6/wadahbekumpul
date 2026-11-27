const pool = require('../db/pool');

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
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

    await client.query("SELECT pg_advisory_xact_lock(hashtext('transaction_code'))");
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

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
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
    return { ...t, hpp: Number(t.hpp), gross_profit: Number(t.gross_profit) };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { create };