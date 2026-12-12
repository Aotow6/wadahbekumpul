import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { AlertTriangle, Banknote, CheckCircle2, QrCode, Sparkles } from 'lucide-react';
import IngredientPurchaseFields from '../../components/IngredientPurchaseFields';
import ExpenseAiSuggest from '../../components/ExpenseAiSuggest';
import { toBaseUnit } from '../../utils/expenseAi';
import { api } from '../../utils/api';
import { formatDate } from '../../utils/dates';

const todayWita = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Makassar' });
const rupiah = (value) => `Rp${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;

const METHODS = [
  { value: 'Tunai', label: 'Tunai', icon: <Banknote size={14} /> },
  { value: 'QRIS', label: 'QRIS', icon: <QrCode size={14} /> },
  { value: null, label: 'Tidak dicatat', icon: null },
];

const fetchExpenseData = (date) => Promise.all([
  api('/expenses/categories'),
  api(`/expenses?date=${date}`),
]);

export default function AdminPengeluaran() {
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(todayWita);
  const [categoryId, setCategoryId] = useState(null);
  const [method, setMethod] = useState(null);
  const [purchaseName, setPurchaseName] = useState('');
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [packageCount, setPackageCount] = useState('1');
  const [packSize, setPackSize] = useState('');
  const [unit, setUnit] = useState('gram');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [pendingPurchase, setPendingPurchase] = useState(null);
  const [aiLogId, setAiLogId] = useState(null);
  const [suggestedCategoryId, setSuggestedCategoryId] = useState(null);

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const [expenseCategories, rows] = await Promise.all([
        api('/expenses/categories'),
        api(`/expenses?date=${date}`),
      ]);
      setCategories(expenseCategories);
      setExpenses(rows);
      setCategoryId((current) => current ?? expenseCategories[0]?.id ?? null);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    let active = true;
    fetchExpenseData(date)
      .then(([expenseCategories, rows]) => {
        if (!active) return;
        setCategories(expenseCategories);
        setExpenses(rows);
        setCategoryId((current) => current ?? expenseCategories[0]?.id ?? null);
      })
      .catch((err) => {
        if (active) setLoadError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [date]);

  const activeCategory = categories.find((category) => category.id === categoryId);
  const activeExpenses = expenses.filter((expense) => expense.status !== 'BATAL');
  const total = useMemo(
    () => activeExpenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0),
    [activeExpenses]
  );

  const handleAmountChange = (event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 9);
    setAmountText(digits ? `Rp${Number(digits).toLocaleString('id-ID')}` : '');
  };

  const saveExpense = async () => {
    if (saving || pendingPurchase) return;
    const amount = Number(amountText.replace(/\D/g, ''));
    setSaved(false);
    setSaveError('');
    if (description.trim().length < 3) return setSaveError('Deskripsi minimal 3 huruf.');
    if (!amount) return setSaveError('Isi nominal pengeluaran.');
    if (!categoryId) return setSaveError('Pilih kategori dulu.');
    if (activeCategory?.in_hpp && purchaseName.trim().length < 2) {
      return setSaveError('Nama bahan minimal 2 huruf.');
    }
    if (activeCategory?.in_hpp && (!Number.isInteger(Number(packageCount)) || Number(packageCount) < 1 || Number(packSize) <= 0)) {
      return setSaveError('Isi jumlah kemasan dan isi per kemasan yang valid.');
    }

    setSaving(true);
    let expenseSaved = false;
    try {
      const body = {
        description: description.trim(),
        amount,
        category_id: categoryId,
        payment_method: method,
      };
      if (date && date !== todayWita()) body.spent_at = `${date}T12:00:00+08:00`;
      if (aiLogId) {
        body.ai_log_id = aiLogId;
        body.suggested_category_id = suggestedCategoryId;
      }
      const expense = await api('/expenses', { method: 'POST', body });
      expenseSaved = true;

      setDescription('');
      setAmountText('');
      setAiLogId(null);
      setSuggestedCategoryId(null);

      if (activeCategory?.in_hpp) {
        const purchaseBody = {
          ...(selectedIngredient ? { ingredient_id: selectedIngredient.id } : { name: purchaseName.trim() }),
          unit,
          package_count: Number(packageCount),
          pack_size: Number(packSize),
        };
        const pending = { expenseId: expense.id, body: purchaseBody };
        try {
          await api(`/expenses/${expense.id}/purchase`, { method: 'POST', body: purchaseBody });
          setPurchaseName('');
          setSelectedIngredient(null);
          setPackageCount('1');
          setPackSize('');
        } catch (err) {
          setPendingPurchase(pending);
          setSaveError(`Pengeluaran sudah tercatat, tetapi detail bahan belum tersimpan: ${err.message}. Coba simpan detail bahan lagi tanpa mengirim ulang pengeluaran.`);
          await loadData();
          return;
        }
      }

      setSaved(true);
      await loadData();
    } catch (err) {
      setSaveError(expenseSaved
        ? `Pengeluaran sudah tercatat, tetapi terjadi kesalahan: ${err.message}. Jangan kirim ulang pengeluaran.`
        : err.message);
    } finally {
      setSaving(false);
    }
  };

  const retryPendingPurchase = async () => {
    if (!pendingPurchase || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      await api(`/expenses/${pendingPurchase.expenseId}/purchase`, {
        method: 'POST',
        body: pendingPurchase.body,
      });
      setPendingPurchase(null);
      setPurchaseName('');
      setSelectedIngredient(null);
      setPackageCount('1');
      setPackSize('');
      setSaved(true);
      await loadData();
    } catch (err) {
      setSaveError(`Detail bahan masih belum tersimpan: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // Menerapkan saran AI ke form. Kategori selalu diisi; isian lain hanya bila masih kosong.
  const applyAiSuggestion = (suggestion) => {
    setAiLogId(suggestion.ai_log_id ?? null);
    setSuggestedCategoryId(suggestion.category_id ?? null);
    if (suggestion.category_id) setCategoryId(suggestion.category_id);
    if (suggestion.amount && !amountText) setAmountText(`Rp${Number(suggestion.amount).toLocaleString('id-ID')}`);
    if (suggestion.payment_method && method === null) setMethod(suggestion.payment_method);
    if (suggestion.date && suggestion.date <= todayWita()) setDate(suggestion.date);
    if (suggestion.material_name && !purchaseName) {
      setPurchaseName(suggestion.material_name);
      setSelectedIngredient(null);
      const base = toBaseUnit(suggestion.unit, suggestion.content_per_package);
      if (base) {
        setUnit(base.unit);
        setPackSize(String(base.packSize));
      }
      if (suggestion.package_count > 0) setPackageCount(String(Math.round(suggestion.package_count)));
    }
  };

  const changePurchaseName = (value) => {
    setPurchaseName(value);
    setSelectedIngredient(null);
  };

  const selectIngredient = (ingredient) => {
    setSelectedIngredient(ingredient);
    if (ingredient) {
      setPurchaseName(ingredient.name);
      setUnit(ingredient.unit);
      setPackSize(ingredient.pack_size == null ? '' : String(ingredient.pack_size));
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full overflow-hidden">
      <PageHeader
        title="Pengeluaran"
        subtitle="Catat belanja dan biaya harian. Kategori bisa disarankan AI, dan kamu yang memutuskan. Belanja bahan baku juga memperbarui daftar bahan."
      />

      {loadError && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{loadError}</p>
          <button type="button" onClick={loadData} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-4 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl md:text-2xl font-bold text-brand-maroon font-display mb-6">Catat pengeluaran</h2>

            <div className="mb-5">
              <label htmlFor="admin-exp-desc" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Deskripsi</label>
              <textarea
                id="admin-exp-desc"
                rows={2}
                maxLength={200}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Beli susu UHT 12 liter"
                className="block w-full min-h-[3.25rem] max-h-48 resize-y bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
              />
              <p className="mt-1 text-right text-[10px] font-medium text-gray-400">{description.length}/200</p>
              <ExpenseAiSuggest description={description} onApply={applyAiSuggestion} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label htmlFor="admin-exp-amount" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Nominal</label>
                <input
                  id="admin-exp-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountText}
                  onChange={handleAmountChange}
                  placeholder="Rp216.000"
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-mono"
                />
              </div>
              <div>
                <label htmlFor="admin-exp-date" className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Tanggal</label>
                <input
                  id="admin-exp-date"
                  type="date"
                  value={date}
                  max={todayWita()}
                  onChange={(event) => setDate(event.target.value)}
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
                />
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="block text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Kategori</span>
                {aiLogId && (
                  <span className="flex items-center gap-1 bg-[#EBDCA4] text-brand-maroon text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded-full border border-brand-maroon">
                    <Sparkles size={10} /> Disarankan AI
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {loading && <p className="text-sm text-gray-500">Memuat kategori…</p>}
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setCategoryId(category.id)}
                    className={`px-3 py-1.5 md:px-4 md:py-2 rounded-full text-xs md:text-sm font-bold border-2 border-brand-maroon transition-colors ${
                      categoryId === category.id ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                    }`}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </div>

            {activeCategory?.in_hpp && (
              <IngredientPurchaseFields
                name={purchaseName}
                onNameChange={changePurchaseName}
                onSelectIngredient={selectIngredient}
                selectedIngredient={selectedIngredient}
                packageCount={packageCount}
                onPackageCountChange={setPackageCount}
                packSize={packSize}
                onPackSizeChange={setPackSize}
                unit={unit}
                onUnitChange={setUnit}
              />
            )}

            <div className="mb-6">
              <label className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Dibayar dengan</label>
              <div className="flex border-2 border-brand-maroon rounded-xl overflow-hidden">
                {METHODS.map((item, index) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setMethod(item.value)}
                    className={`flex-1 py-2.5 flex items-center justify-center gap-2 text-xs md:text-sm font-bold transition-colors ${
                      index < METHODS.length - 1 ? 'border-r-2 border-brand-maroon' : ''
                    } ${method === item.value ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'}`}
                  >
                    {item.icon} {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-xl p-3 md:p-4 flex items-start gap-3 mb-8">
              <AlertTriangle size={18} className="text-brand-orange flex-shrink-0 mt-0.5" />
              <p className="text-xs md:text-sm font-medium text-brand-maroon leading-relaxed">
                {activeCategory?.in_hpp
                  ? 'Kategori ini sudah masuk ke HPP lewat resep, jadi tidak dipotong dua kali di laba rugi.'
                  : 'Pengeluaran kategori ini akan mengurangi laba di laporan.'}
              </p>
            </div>

            <button
              type="button"
              onClick={saveExpense}
              disabled={saving || loading || Boolean(pendingPurchase)}
              className="w-full bg-brand-orange text-white font-bold text-base md:text-lg py-3 md:py-4 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 size={20} /> {saving ? 'Menyimpan…' : 'Simpan pengeluaran'}
            </button>
            {saveError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-600">{saveError}</p>}
            {pendingPurchase && (
              <button type="button" onClick={retryPendingPurchase} disabled={saving} className="mt-3 w-full rounded-xl border-2 border-brand-maroon bg-white py-2.5 text-sm font-bold text-brand-maroon disabled:opacity-50">
                {saving ? 'Menyimpan detail…' : 'Coba simpan detail bahan'}
              </button>
            )}
            {saved && !saveError && <p role="status" className="mt-3 text-center text-sm font-bold text-green-700">Pengeluaran berhasil dicatat.</p>}
          </div>
        </div>

        <div className="lg:col-span-1 min-w-0 space-y-6">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="font-bold text-[10px] md:text-xs tracking-wider uppercase mb-2 text-gray-500">
              Total pengeluaran {date === todayWita() ? 'hari ini' : `tanggal ${formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}`}
            </p>
            <h2 className="text-3xl md:text-4xl font-extrabold font-display mb-1 text-brand-maroon break-all">{rupiah(total)}</h2>
            <p className="text-[10px] md:text-xs font-medium text-gray-500">{activeExpenses.length} catatan · dari semua staff</p>
          </div>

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
                      {item.category?.toUpperCase()}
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
              {!loading && !expenses.length && <p className="text-sm text-gray-500 text-center py-4">Belum ada pengeluaran pada tanggal ini.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
