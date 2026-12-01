import React, { useCallback, useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { AlertTriangle, Banknote, CheckCircle2, QrCode, Sparkles } from 'lucide-react';
import { api } from '../../utils/api';

// Tanggal hari ini dalam WITA, format YYYY-MM-DD
const todayWita = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Makassar' });
const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

const METHODS = [
  { value: 'Tunai', label: 'Tunai', icon: <Banknote size={14} /> },
  { value: 'QRIS', label: 'QRIS', icon: <QrCode size={14} /> },
  { value: null, label: 'Tidak dicatat', icon: null },
];

export default function StaffPengeluaran() {
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(todayWita);
  const [categoryId, setCategoryId] = useState(null);
  const [method, setMethod] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const [cats, rows] = await Promise.all([api('/expenses/categories'), api('/expenses')]);
      setCategories(cats);
      setExpenses(rows);
      setCategoryId((current) => current ?? cats[0]?.id ?? null);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeCategory = categories.find((c) => c.id === categoryId);
  const activeExpenses = expenses.filter((e) => e.status === 'AKTIF');
  const totalToday = activeExpenses.reduce((sum, e) => sum + e.amount, 0);

  const handleAmountChange = (event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 9);
    setAmountText(digits ? `Rp${Number(digits).toLocaleString('id-ID')}` : '');
  };

  const saveExpense = async () => {
    if (saving) return;
    const amount = Number(amountText.replace(/\D/g, ''));
    setSaved(false);
    if (description.trim().length < 3) return setSaveError('Deskripsi minimal 3 huruf.');
    if (!amount) return setSaveError('Isi nominal pengeluaran.');
    if (!categoryId) return setSaveError('Pilih kategori dulu.');

    setSaving(true);
    setSaveError('');
    try {
      const body = { description: description.trim(), amount, category_id: categoryId, payment_method: method };
      // Tanggal hari ini = waktu sekarang; tanggal lampau dicatat tengah hari WITA
      if (date && date !== todayWita()) body.spent_at = `${date}T12:00:00+08:00`;
      await api('/expenses', { method: 'POST', body });
      setSaved(true);
      setDescription('');
      setAmountText('');
      await loadData();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full overflow-hidden">
      <PageHeader
        title="Pengeluaran"
        subtitle="Catat belanja dan biaya harian. Saran kategori AI masih dalam pengerjaan (WIP)."
      />

      {loadError && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{loadError}</p>
          <button type="button" onClick={loadData} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">

        {/* KOLOM KIRI (Form) */}
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-4 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl md:text-2xl font-bold text-brand-maroon font-display mb-6">Catat pengeluaran</h2>

            {/* Deskripsi */}
            <div className="mb-5">
              <label htmlFor="exp-desc" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Deskripsi</label>
              <textarea
                id="exp-desc"
                rows={2}
                maxLength={200}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Beli susu UHT 12 liter"
                className="block w-full min-h-[3.25rem] max-h-48 resize-y bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
              />
              <p className="mt-1 text-right text-[10px] font-medium text-gray-400">{description.length}/200</p>
            </div>

            {/* Nominal & Tanggal */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label htmlFor="exp-amount" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Nominal</label>
                <input
                  id="exp-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountText}
                  onChange={handleAmountChange}
                  placeholder="Rp216.000"
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-mono"
                />
              </div>
              <div>
                <label htmlFor="exp-date" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Tanggal</label>
                <input
                  id="exp-date"
                  type="date"
                  value={date}
                  max={todayWita()}
                  onChange={(event) => setDate(event.target.value)}
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
                />
              </div>
            </div>

            {/* Kategori */}
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <label className="block text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Kategori</label>
                <span
                  title="Saran kategori otomatis dari AI masih dalam pengerjaan"
                  className="flex items-center gap-1 bg-[#EBDCA4] text-brand-maroon text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded-full border border-dashed border-brand-maroon opacity-80"
                >
                  <Sparkles size={10} /> Disarankan AI · WIP
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {loading && <p className="text-sm text-gray-500">Memuat kategori…</p>}
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`px-3 py-1.5 md:px-4 md:py-2 rounded-full text-xs md:text-sm font-bold border-2 border-brand-maroon transition-colors ${
                      categoryId === cat.id ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Metode bayar (opsional) */}
            <div className="mb-6">
              <label className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Dibayar dengan</label>
              <div className="flex border-2 border-brand-maroon rounded-xl overflow-hidden">
                {METHODS.map((m, index) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => setMethod(m.value)}
                    className={`flex-1 py-2.5 flex items-center justify-center gap-2 text-xs md:text-sm font-bold transition-colors ${
                      index < METHODS.length - 1 ? 'border-r-2 border-brand-maroon' : ''
                    } ${method === m.value ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'}`}
                  >
                    {m.icon} {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Keterangan dampak ke laba rugi */}
            <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-xl p-3 md:p-4 flex items-start gap-3 mb-8">
              <AlertTriangle size={18} className="text-brand-orange flex-shrink-0 mt-0.5" />
              <p className="text-xs md:text-sm font-medium text-brand-maroon leading-relaxed">
                {activeCategory?.in_hpp
                  ? 'Kategori ini sudah masuk ke HPP lewat resep, jadi tidak dipotong dua kali di laba rugi.'
                  : 'Pengeluaran kategori ini akan mengurangi laba di laporan.'}
              </p>
            </div>

            {/* Tombol Simpan */}
            <button
              type="button"
              onClick={saveExpense}
              disabled={saving || loading}
              className="w-full bg-brand-orange text-white font-bold text-base md:text-lg py-3 md:py-4 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 size={20} /> {saving ? 'Menyimpan…' : 'Simpan pengeluaran'}
            </button>
            {saveError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-600">{saveError}</p>}
            {saved && !saveError && <p role="status" className="mt-3 text-center text-sm font-bold text-green-700">Pengeluaran berhasil dicatat.</p>}
          </div>
        </div>

        {/* KOLOM KANAN (Rekap & Riwayat) */}
        <div className="lg:col-span-1 min-w-0 space-y-6">

          {/* Kartu Rekap */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="font-bold text-[10px] md:text-xs tracking-wider uppercase mb-2 text-gray-500">Pengeluaran kamu hari ini</p>
            <h2 className="text-3xl md:text-4xl font-extrabold font-display mb-1 text-brand-maroon break-all">{rupiah(totalToday)}</h2>
            <p className="text-[10px] md:text-xs font-medium text-gray-500">{activeExpenses.length} catatan</p>
          </div>

          {/* Kartu Riwayat */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sudah tercatat</h3>

            <div className="flex flex-col gap-4">
              {loading && <p className="text-sm text-gray-500 text-center py-4">Memuat…</p>}
              {expenses.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between border-b border-gray-100 pb-4 last:border-0 last:pb-0 gap-2 ${
                    item.status === 'BATAL' ? 'opacity-50 line-through' : ''
                  }`}
                >
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <span className="text-xs md:text-sm font-bold text-brand-maroon break-words whitespace-pre-line">{item.description}</span>
                    <span className="text-[8px] md:text-[9px] font-bold text-brand-maroon bg-[#FDF8E8] border border-brand-maroon px-2 py-0.5 rounded-full w-fit">
                      {item.category.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 md:gap-3 shrink-0">
                    <span className="font-mono text-xs md:text-sm font-medium text-brand-maroon">{rupiah(item.amount)}</span>
                    <div className="w-6 h-6 md:w-7 md:h-7 rounded-full border border-brand-maroon flex items-center justify-center text-[9px] md:text-[10px] font-bold text-brand-maroon bg-white">
                      {item.staff_name?.charAt(0) || '?'}
                    </div>
                  </div>
                </div>
              ))}
              {!loading && !expenses.length && <p className="text-sm text-gray-500 text-center py-4">Belum ada pengeluaran hari ini.</p>}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}