import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import { api, getUser } from '../utils/api';

const PAGE_SIZE = 6;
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
  const [resetError, setResetError] = useState('');
  const [pendingReset, setPendingReset] = useState(null);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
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

  useEffect(() => {
    const refresh = () => setReloadKey((key) => key + 1);
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const selectedItem = useMemo(
    () => items.find((item) => String(item.ingredient_id) === selectedId),
    [items, selectedId]
  );
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => item.name.toLowerCase().includes(query));
  }, [items, search]);
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const pageItems = filteredItems.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE);

  const selectIngredient = (id) => {
    setSelectedId(id);
    const item = items.find((row) => String(row.ingredient_id) === id);
    if (!item) return;
    setFullPackages(String(item.opening_stock?.full_packages ?? 0));
    setOpenPackRemaining(String(item.opening_stock?.open_pack_remaining ?? 0));
    setPackSize(String(item.opening_stock?.pack_size ?? item.current_pack_size ?? ''));
    setMessage('');
  };

  const persistOpeningStock = async (reset) => {
    setSaving(true);
    setError('');
    setMessage('');
    setResetError('');
    try {
      await api(`/inventory/${reset.ingredientId}/opening`, { method: 'PUT', body: reset.body });
      setPendingReset(null);
      setMessage(`Saldo awal ${reset.name} berhasil disimpan.`);
      setLoading(true);
      setReloadKey((key) => key + 1);
    } catch (err) {
      if (pendingReset) setResetError(err.message);
      else setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveOpeningStock = async (event) => {
    event.preventDefault();
    if (!selectedItem || saving) return;
    const reset = {
      ingredientId: selectedItem.ingredient_id,
      name: selectedItem.name,
      body: {
        full_packages: Number(fullPackages),
        open_pack_remaining: Number(openPackRemaining),
        pack_size: Number(packSize),
        unit: selectedItem.unit,
      },
    };
    if (!Number.isInteger(reset.body.full_packages) || reset.body.full_packages < 0
      || !Number.isFinite(reset.body.open_pack_remaining) || reset.body.open_pack_remaining < 0
      || !Number.isFinite(reset.body.pack_size) || reset.body.pack_size <= 0
      || reset.body.open_pack_remaining >= reset.body.pack_size) {
      setError('Masukkan saldo awal yang valid. Sisa kemasan terbuka harus kurang dari isi satu kemasan.');
      return;
    }
    setError('');
    setMessage('');
    if (selectedItem.tracked_from) {
      setResetError('');
      setPendingReset(reset);
      return;
    }
    await persistOpeningStock(reset);
  };

  const confirmOpeningStockReset = () => {
    if (!pendingReset || saving) return;
    persistOpeningStock(pendingReset);
  };

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-8">
      <PageHeader
        title="Stok bahan"
        subtitle="Pembelian bahan mulai dilacak otomatis. Catat saldo awal fisik jika ingin memasukkan stok yang sudah tersedia."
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
          <p className="mb-4 text-sm text-gray-600">Masukkan jumlah kemasan utuh dan sisa isi dari satu kemasan yang sedang terbuka. Ini menjadi dasar tracking untuk stok yang sudah tersedia.</p>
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
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-xl font-bold text-brand-maroon">Ringkasan stok</h2>
          <label className="flex w-full items-center gap-2 rounded-xl border-2 border-brand-maroon px-3 py-2 sm:max-w-xs">
            <Search size={16} className="shrink-0 text-gray-400" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama bahan..."
              aria-label="Cari nama bahan"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-500">Memuat stok…</p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">Belum ada bahan aktif di daftar bahan.</p>
        ) : filteredItems.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">Bahan tidak ditemukan.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pageItems.map((item) => (
              <article key={item.ingredient_id} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-brand-maroon">{item.name}</h3>
                    <p className="text-xs text-gray-500">
                      {item.tracking_status === 'TERCATAT'
                        ? `Tracking sejak ${trackedDate(item.tracked_from)}`
                        : 'Tracking belum dimulai'}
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
                      ? 'Catat pembelian bahan lewat Pengeluaran agar tracking dimulai otomatis, atau tetapkan saldo awal fisik di atas.'
                      : 'Catat pembelian bahan lewat Pengeluaran untuk mulai tracking. Stok yang tersedia sebelum pembelian pertama tidak ikut dihitung.'}
                  </p>
                )}
              </article>
            ))}
            </div>
            <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-500">
                Menampilkan {(visiblePage - 1) * PAGE_SIZE + 1}–{Math.min(visiblePage * PAGE_SIZE, filteredItems.length)} dari {filteredItems.length} bahan
              </p>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={visiblePage === 1}
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-brand-maroon px-3 py-2 text-sm font-bold text-brand-maroon hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} /> Sebelumnya
                </button>
                <span className="whitespace-nowrap text-sm font-bold text-brand-maroon">
                  {visiblePage} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                  disabled={visiblePage === pageCount}
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-brand-maroon px-3 py-2 text-sm font-bold text-brand-maroon hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Berikutnya <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {pendingReset && (
        <Modal
          title="Reset tracking stok?"
          onClose={() => {
            if (!saving) {
              setPendingReset(null);
              setResetError('');
            }
          }}
        >
          <div className="mb-5 flex gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950">
            <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-600" />
            <p className="text-sm leading-relaxed">
              Menyimpan saldo baru untuk <strong>{pendingReset.name}</strong> akan mereset tracking mulai sekarang.
              Nilai yang Anda masukkan akan menjadi saldo awal baru. Pembelian dan pemakaian sebelum waktu penyimpanan
              tidak lagi dihitung dalam ringkasan stok.
            </p>
          </div>
          {resetError && <p role="alert" className="mb-4 text-sm font-bold text-red-700">{resetError}</p>}
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setPendingReset(null);
                setResetError('');
              }}
              className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon disabled:opacity-50"
            >
              Kembali
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={confirmOpeningStockReset}
              className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Reset tracking & simpan'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
