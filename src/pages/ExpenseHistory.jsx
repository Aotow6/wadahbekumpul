import React, { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { api, getUser } from '../utils/api';

const money = (value) => `Rp${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;
const dateTime = (value) => new Date(value).toLocaleString('id-ID', {
  timeZone: 'Asia/Makassar',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export default function ExpenseHistory() {
  const isAdmin = getUser()?.role === 'admin';
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [filters, setFilters] = useState({ from: '', to: '', category_id: '' });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (value) query.set(key, value);
    });
    const queryString = query.toString();

    Promise.all([
      api(`/expenses/history${queryString ? `?${queryString}` : ''}`),
      api('/expenses/categories'),
    ])
      .then(([rows, expenseCategories]) => {
        if (active) {
          setExpenses(rows);
          setCategories(expenseCategories);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [appliedFilters, reloadKey]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-8">
      <PageHeader
        title="Riwayat pengeluaran"
        subtitle={isAdmin
          ? 'Riwayat seluruh pengeluaran yang dicatat admin dan staff.'
          : 'Riwayat pengeluaran yang kamu catat.'}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setLoading(true);
          setError('');
          setAppliedFilters({ ...filters });
        }}
        className="mb-6 grid grid-cols-1 gap-4 rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Dari tanggal
          <input
            type="date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(event) => updateFilter('from', event.target.value)}
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-3 py-2 text-sm text-gray-900"
          />
        </label>
        <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Sampai tanggal
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(event) => updateFilter('to', event.target.value)}
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-3 py-2 text-sm text-gray-900"
          />
        </label>
        <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Kategori
          <select
            value={filters.category_id}
            onChange={(event) => updateFilter('category_id', event.target.value)}
            className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2 text-sm text-gray-900"
          >
            <option value="">Semua kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="self-end rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2.5 font-bold text-white disabled:opacity-50"
        >
          Terapkan filter
        </button>
      </form>

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{error}</p>
          <button type="button" onClick={() => { setLoading(true); setError(''); setReloadKey((key) => key + 1); }} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      <section className="overflow-hidden rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-brand-maroon">Catatan pengeluaran</h2>
          <span className="text-sm text-gray-500">{expenses.length} catatan</span>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-500">Memuat riwayat…</p>
        ) : expenses.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">Tidak ada pengeluaran pada filter ini.</p>
        ) : (
          <div className="space-y-3">
            {expenses.map((expense) => (
              <article key={expense.id} className={`rounded-2xl border border-gray-200 p-4 ${expense.status === 'BATAL' ? 'bg-gray-50 opacity-70' : ''}`}>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-bold text-brand-maroon">{expense.description}</h3>
                      <span className="rounded-full border border-brand-maroon bg-[#FDF8E8] px-2 py-0.5 text-[10px] font-bold text-brand-maroon">
                        {expense.category}
                      </span>
                      {expense.status === 'BATAL' && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">DIBATALKAN</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {dateTime(expense.spent_at)} · {expense.code}
                      {isAdmin && expense.staff_name ? ` · Diinput ${expense.staff_name}` : ''}
                    </p>
                    {expense.ingredient_name_snapshot && (
                      <p className="mt-2 text-xs text-gray-700">
                        Bahan: <strong>{expense.ingredient_name_snapshot}</strong>
                        {' · '}{expense.package_count} kemasan × {Number(expense.pack_size).toLocaleString('id-ID')} {expense.unit}
                        {' · '}{money(expense.purchase_price)} / kemasan
                      </p>
                    )}
                    {expense.cancel_reason && (
                      <p className="mt-1 text-xs text-red-700">Alasan pembatalan: {expense.cancel_reason}</p>
                    )}
                  </div>
                  <p className="shrink-0 font-mono font-bold text-brand-maroon">{money(expense.amount)}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
