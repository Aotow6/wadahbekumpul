const pool = require('../db/pool');
const { fail } = require('../utils/http');

async function categories() {
  const { rows } = await pool.query(
    'SELECT id, name, in_hpp FROM expense_categories ORDER BY id'
  );
  return rows;
}

async function create(user, {
  description, amount, category_id, payment_method = null, spent_at = null,
  ai_log_id = null, suggested_category_id = null,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const sh = await client.query(
      'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
      [user.id]
    );
    if (user.role !== 'admin' && !sh.rows[0]) {
      throw fail(409, 'Mulai shift dulu sebelum mencatat pengeluaran');
    }

    await client.query("SELECT pg_advisory_xact_lock(hashtext('expense_code'))");
    const cnt = await client.query('SELECT COUNT(*)::int AS n FROM expenses');
    const code = `EXP-${String(cnt.rows[0].n + 1).padStart(4, '0')}`;

    // Hanya log AI milik akun ini yang boleh ditautkan
    let aiLogId = null;
    if (ai_log_id) {
      const own = await client.query(
        'SELECT id FROM ai_logs WHERE id = $1 AND created_by = $2',
        [ai_log_id, user.id]
      );
      aiLogId = own.rows[0] ? own.rows[0].id : null;
    }

    const { rows } = await client.query(
      `INSERT INTO expenses
         (code, staff_id, shift_id, spent_at, description, amount, category_id, payment_method,
          suggested_category_id, ai_log_id)
       VALUES ($1, $2, $3, COALESCE($4, now()), $5, $6, $7, $8, $9, $10)
       RETURNING id, code, spent_at, description, amount, category_id, payment_method`,
      [code, user.id, sh.rows[0] ? sh.rows[0].id : null, spent_at,
       description, amount, category_id, payment_method,
       aiLogId ? suggested_category_id : null, aiLogId]
    );

    if (aiLogId) {
      await client.query(
        `UPDATE ai_logs
         SET user_decision = CASE WHEN $2::int IS NOT NULL AND $2::int = $3::int
                                  THEN 'DIKONFIRMASI' ELSE 'DIUBAH' END,
             decided_at = now()
         WHERE id = $1 AND user_decision = 'MENUNGGU'`,
        [aiLogId, suggested_category_id, category_id]
      );
    }
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function list(user, { date = null }) {
  const staffId = user.role === 'admin' ? null : user.id;
  const { rows } = await pool.query(
    `SELECT e.id, e.code, e.spent_at, e.description, e.amount, e.payment_method,
            e.status, e.cancel_reason, c.name AS category, c.in_hpp, s.name AS staff_name
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN staff s ON s.id = e.staff_id
     WHERE (e.spent_at AT TIME ZONE 'Asia/Makassar')::date
             = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
       AND ($2::int IS NULL OR e.staff_id = $2)
     ORDER BY e.spent_at DESC`,
    [date, staffId]
  );
  return rows;
}

async function history(user, { from = null, to = null, category_id = null, staff_id = null }) {
  const visibleStaffId = user.role === 'admin' ? staff_id : user.id;
  const { rows } = await pool.query(
    `SELECT e.id, e.code, e.spent_at, e.description, e.amount, e.payment_method,
            e.status, e.cancel_reason, e.canceled_at, c.id AS category_id, c.name AS category,
            c.in_hpp, s.id AS staff_id, s.name AS staff_name,
            p.ingredient_id, p.ingredient_name_snapshot, p.package_count, p.pack_size, p.unit,
            p.purchase_price
     FROM expenses e
     JOIN expense_categories c ON c.id = e.category_id
     JOIN staff s ON s.id = e.staff_id
     LEFT JOIN ingredient_purchase_records p ON p.expense_id = e.id
     WHERE ($1::date IS NULL OR (e.spent_at AT TIME ZONE 'Asia/Makassar')::date >= $1::date)
       AND ($2::date IS NULL OR (e.spent_at AT TIME ZONE 'Asia/Makassar')::date <= $2::date)
       AND ($3::int IS NULL OR e.category_id = $3)
       AND ($4::int IS NULL OR e.staff_id = $4)
     ORDER BY e.spent_at DESC, e.id DESC`,
    [from, to, category_id, visibleStaffId]
  );
  return rows;
}

async function attachPurchase(user, expenseId, purchase) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: expenseRows } = await client.query(
      `SELECT e.id, e.staff_id, e.category_id, e.amount, e.status, c.in_hpp
       FROM expenses e
       JOIN expense_categories c ON c.id = e.category_id
       WHERE e.id = $1 FOR UPDATE`,
      [expenseId]
    );
    const expense = expenseRows[0];
    if (!expense) throw fail(404, 'Pengeluaran tidak ditemukan');
    if (user.role !== 'admin' && expense.staff_id !== user.id) {
      throw fail(403, 'Hanya bisa menambahkan detail bahan ke pengeluaran sendiri');
    }
    if (expense.status !== 'AKTIF') throw fail(409, 'Pengeluaran yang dibatalkan tidak bisa menambah stok');
    if (!expense.in_hpp) throw fail(400, 'Detail bahan hanya berlaku untuk kategori bahan baku atau kemasan');

    await client.query("SELECT pg_advisory_xact_lock(hashtext('ingredient_purchase'))");
    let ingredient;
    if (purchase.ingredient_id) {
      const { rows } = await client.query(
        'SELECT id, name, unit FROM ingredients WHERE id = $1 FOR UPDATE',
        [purchase.ingredient_id]
      );
      ingredient = rows[0];
      if (!ingredient) throw fail(404, 'Bahan yang dipilih tidak ditemukan');
    } else {
      const { rows } = await client.query(
        `SELECT id, name, unit FROM ingredients
         WHERE lower(name) = lower($1) ORDER BY id LIMIT 2 FOR UPDATE`,
        [purchase.name]
      );
      if (rows.length > 1) throw fail(409, 'Ada nama bahan ganda dengan perbedaan huruf besar/kecil; minta admin merapikan daftar bahan');
      ingredient = rows[0];
      if (!ingredient) {
        const { rows: inserted } = await client.query(
          `INSERT INTO ingredients (name, unit, purchase_price, pack_size)
           VALUES ($1, $2, $3, $4)
           RETURNING id, name, unit`,
          [purchase.name, purchase.unit, Math.round(expense.amount / purchase.package_count), purchase.pack_size]
        );
        ingredient = inserted[0];
      }
    }

    if (ingredient.unit !== purchase.unit) {
      throw fail(409, `Satuan ${ingredient.name} sudah terdaftar sebagai ${ingredient.unit}`);
    }

    const { rows: previousRows } = await client.query(
      `SELECT ingredient_id, ingredient_name_snapshot, unit, package_count, pack_size, purchase_price
       FROM ingredient_purchase_records WHERE expense_id = $1 FOR UPDATE`,
      [expenseId]
    );
    const purchasePrice = Math.round(expense.amount / purchase.package_count);
    if (previousRows[0]) {
      const previous = previousRows[0];
      const sameDetails = Number(previous.ingredient_id) === Number(ingredient.id)
        && previous.unit === purchase.unit
        && Number(previous.package_count) === Number(purchase.package_count)
        && Number(previous.pack_size) === Number(purchase.pack_size)
        && Number(previous.purchase_price) === purchasePrice;
      if (!sameDetails) throw fail(409, 'Detail bahan untuk pengeluaran ini sudah tercatat dan tidak bisa diganti');
      await client.query('COMMIT');
      return {
        expense_id: expenseId,
        ingredient_id: ingredient.id,
        name: ingredient.name,
        package_count: Number(previous.package_count),
        pack_size: Number(previous.pack_size),
        unit: previous.unit,
      };
    }

    await client.query(
      `UPDATE ingredients
       SET purchase_price = $2, pack_size = $3, is_active = TRUE, updated_at = now()
       WHERE id = $1`,
      [ingredient.id, purchasePrice, purchase.pack_size]
    );
    await client.query(
      `INSERT INTO ingredient_purchase_records
         (expense_id, ingredient_id, ingredient_name_snapshot, unit, package_count, pack_size,
          purchase_price, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [expenseId, ingredient.id, ingredient.name, purchase.unit, purchase.package_count,
       purchase.pack_size, purchasePrice, user.id]
    );
    await client.query('COMMIT');
    return {
      expense_id: expenseId,
      ingredient_id: ingredient.id,
      name: ingredient.name,
      package_count: purchase.package_count,
      pack_size: purchase.pack_size,
      unit: purchase.unit,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function cancel(user, id, reason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, staff_id, shift_id, status FROM expenses WHERE id = $1 FOR UPDATE',
      [id]
    );
    const e = rows[0];
    if (!e) throw fail(404, 'Pengeluaran tidak ditemukan');
    if (e.status === 'BATAL') throw fail(409, 'Pengeluaran sudah dibatalkan');

    if (user.role !== 'admin') {
      if (e.staff_id !== user.id) throw fail(403, 'Hanya bisa membatalkan pengeluaran sendiri');
      const sh = await client.query(
        'SELECT id FROM shifts WHERE staff_id = $1 AND ended_at IS NULL',
        [user.id]
      );
      if (!sh.rows[0] || sh.rows[0].id !== e.shift_id) {
        throw fail(403, 'Hanya bisa membatalkan pengeluaran dari shift yang sedang berjalan');
      }
    }

    await client.query(
      `UPDATE expenses
       SET status = 'BATAL', cancel_reason = $2, canceled_by = $3, canceled_at = now()
       WHERE id = $1`,
      [id, reason, user.id]
    );
    await client.query('COMMIT');
    return { id: e.id, status: 'BATAL', cancel_reason: reason };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { categories, create, list, history, attachPurchase, cancel };