import React, { useEffect, useMemo, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { api, getUser } from '../utils/api';

const quantity = (value) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });
const trackedDate = (value) => new Date(value).toLocaleString('id-ID', {
  timeZone: 'Asia/Makassar',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export default function Inventory() {
  const isAdmin = getUser()?.role === 'admin';
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [fullPackages, setFullPackages] = useState('0');
  const [openPackRemaining, setOpenPackRemaining] = useState('0');
  const [packSize, setPackSize] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api('/inventory')
      .then((rows) => {
        if (active) {
          setItems(rows);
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
  }, [reloadKey]);

  const selectedItem = useMemo(
    () => items.find((item) => String(item.ingredient_id) === selectedId),
    [items, selectedId]
  );

  const selectIngredient = (id) => {
    setSelectedId(id);
    const item = items.find((row) => String(row.ingredient_id) === id);
    if (!item) return;
    setFullPackages(String(item.opening_stock?.full_packages ?? 0));
    setOpenPackRemaining(String(item.opening_stock?.open_pack_remaining ?? 0));
    setPackSize(String(item.opening_stock?.pack_size ?? item.current_pack_size ?? ''));
    setMessage('');
  };

  const saveOpeningStock = async (event) => {
    event.preventDefault();
    if (!selectedItem || saving) return;
    const body = {
      full_packages: Number(fullPackages),
      open_pack_remaining: Number(openPackRemaining),
      pack_size: Number(packSize),
      unit: selectedItem.unit,
    };
    if (!Number.isInteger(body.full_packages) || body.full_packages < 0
      || !Number.isFinite(body.open_pack_remaining) || body.open_pack_remaining < 0
      || !Number.isFinite(body.pack_size) || body.pack_size <= 0
      || body.open_pack_remaining >= body.pack_size) {
      setError('Masukkan saldo awal yang valid. Sisa kemasan terbuka harus kurang dari isi satu kemasan.');
      return;
    }
    if (selectedItem.tracked_from && !window.confirm(
      'Mengatur saldo awal kembali akan memulai ulang tracking dari sekarang. Pembelian dan pemakaian sebelum waktu ini tidak lagi dihitung. Lanjutkan?'
    )) return;

    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api(`/inventory/${selectedItem.ingredient_id}/opening`, { method: 'PUT', body });
      setMessage(`Saldo awal ${selectedItem.name} berhasil disimpan.`);
      setLoading(true);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-8">
      <PageHeader
        title="Stok bahan"
        subtitle="Pantau sisa isi, kemasan utuh, kemasan yang sudah habis, dan pemakaian bahan dari transaksi."
      />

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{error}</p>
            <button type="button" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }} className="mt-2 font-bold underline">Coba muat ulang</button>
        </div>
      )}
      {message && <p role="status" className="mb-5 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{message}</p>}

      {isAdmin && (
        <form onSubmit={saveOpeningStock} className="mb-6 rounded-3xl border-2 border-brand-maroon bg-white p-5 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
          <h2 className="mb-1 font-display text-xl font-bold text-brand-maroon">Saldo awal fisik</h2>
          <p className="mb-4 text-sm text-gray-600">Masukkan jumlah kemasan utuh dan sisa isi dari satu kemasan yang sedang terbuka.</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <label className="text-xs font-bold uppercase tracking-wide text-gray-500 md:col-span-1">
              Bahan
              <select
                required
                value={selectedId}
                onChange={(event) => selectIngredient(event.target.value)}
                className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm text-gray-900"
              >
                <option value="" disabled>Pilih bahan</option>
                {items.map((item) => (
                  <option key={item.ingredient_id} value={item.ingredient_id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
              Kemasan utuh
              <input
                required
                type="number"
                min="0"
                step="1"
                value={fullPackages}
                onChange={(event) => setFullPackages(event.target.value)}
                className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-3 py-2.5 text-sm text-gray-900"
              />
            </label>
            <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
              Sisa isi kemasan terbuka
              <input
                required
                type="number"
                min="0"
                step="any"
                value={openPackRemaining}
                onChange={(event) => setOpenPackRemaining(event.target.value)}
                className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-3 py-2.5 text-sm text-gray-900"
              />
            </label>
            <label className="text-xs font-bold uppercase tracking-wide text-gray-500">
              Isi per kemasan ({selectedItem?.unit || 'satuan'})
              <input
                required
                type="number"
                min="0.001"
                step="any"
                value={packSize}
                onChange={(event) => setPackSize(event.target.value)}
                className="mt-2 w-full rounded-xl border-2 border-brand-maroon px-3 py-2.5 text-sm text-gray-900"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving || loading || !selectedItem}
            className="mt-4 rounded-xl border-2 border-brand-maroon bg-brand-orange px-5 py-2.5 font-bold text-white disabled:opacity-50"
          >
            {saving ? 'Menyimpan…' : 'Simpan saldo awal'}
          </button>
        </form>
      )}

      <section className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-brand-maroon">Ringkasan stok</h2>
          <span className="text-sm text-gray-500">{items.length} bahan</span>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-500">Memuat stok…</p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">Belum ada bahan aktif di daftar bahan.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {items.map((item) => (
              <article key={item.ingredient_id} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-brand-maroon">{item.name}</h3>
                    <p className="text-xs text-gray-500">
                      {item.tracking_status === 'TERCATAT'
                        ? `Tracking sejak ${trackedDate(item.tracked_from)}`
                        : 'Saldo awal belum dicatat'}
                    </p>
                  </div>
                  {item.stock_deficit > 0 && (
                    <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">
                      Stok kurang {quantity(item.stock_deficit)} {item.unit}
                    </span>
                  )}
                  {item.tracking_status !== 'TERCATAT' && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">Belum dilacak</span>
                  )}
                </div>
                {item.tracking_status === 'TERCATAT' ? (
                  <>
                    <p className="mt-4 text-2xl font-extrabold text-brand-maroon">
                      {quantity(Math.max(0, Number(item.stock_quantity)))} <span className="text-sm font-bold">{item.unit} tersisa</span>
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <p><span className="block text-xs text-gray-500">Kemasan utuh tersisa</span><strong>{quantity(item.unopened_packages)}</strong></p>
                      <p><span className="block text-xs text-gray-500">Kemasan habis</span><strong>{quantity(item.empty_packages)}</strong></p>
                      <p className="col-span-2">
                        <span className="block text-xs text-gray-500">Kemasan terbuka</span>
                        <strong>
                          {item.open_package_remaining == null
                            ? 'Tidak ada kemasan terbuka'
                            : `${quantity(item.open_package_remaining)} / ${quantity(item.open_package_size)} ${item.unit} tersisa · ${quantity(item.open_package_used)} ${item.unit} terpakai`}
                        </strong>
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 rounded-xl bg-[#FDF8E8] p-3 text-sm text-gray-700">
                    {isAdmin
                      ? 'Tetapkan saldo awal di atas agar pembelian dan pemakaian berikutnya mulai dilacak.'
                      : 'Minta admin mencatat saldo awal fisik untuk mulai melacak bahan ini.'}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
