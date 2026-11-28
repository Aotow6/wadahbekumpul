const pool = require('../db/pool');

const num = (v) => (v === null ? null : Number(v));

async function summary({ from = null, to = null }) {
  const { rows } = await pool.query(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, transactions, sales, hpp, gross_profit,
            cups, playbox, playbox_hours, expenses_deducted, profit_loss, hpp_incomplete
     FROM v_daily_summary
     WHERE day BETWEEN COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date - 29)
                   AND COALESCE($2::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
     ORDER BY day DESC`,
    [from, to]
  );

  const days = rows.map((r) => ({
    ...r,
    transactions: Number(r.transactions),
    hpp: num(r.hpp),
    gross_profit: num(r.gross_profit),
    profit_loss: num(r.profit_loss),
  }));

  const totals = days.reduce(
    (t, d) => ({
      transactions: t.transactions + d.transactions,
      sales: t.sales + d.sales,
      hpp: t.hpp + d.hpp,
      cups: t.cups + d.cups,
      playbox: t.playbox + d.playbox,
      expenses_deducted: t.expenses_deducted + d.expenses_deducted,
      profit_loss: t.profit_loss + d.profit_loss,
    }),
    { transactions: 0, sales: 0, hpp: 0, cups: 0, playbox: 0, expenses_deducted: 0, profit_loss: 0 }
  );

  return { days, totals };
}

async function ingredientUsage({ date = null }) {
  const { rows } = await pool.query(
    `SELECT ingredient_id, name, unit, qty_used, cost
     FROM v_daily_ingredient_usage
     WHERE day = COALESCE($1::date, (now() AT TIME ZONE 'Asia/Makassar')::date)
     ORDER BY name`,
    [date]
  );
  return rows.map((r) => ({ ...r, qty_used: num(r.qty_used), cost: num(r.cost) }));
}

module.exports = { summary, ingredientUsage };