import React, { useMemo, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { AlertTriangle, Plus, Search } from 'lucide-react';

const initialExpenses = [
  { id: 1, title: 'Cup 12 oz, 1 sleeve', category: 'Kemasan', amount: 85000, date: '24 Nov 2026', staff: 'Bagas' },
  { id: 2, title: 'Sabun cuci dan tisu', category: 'Operasional', amount: 45000, date: '24 Nov 2026', staff: 'Rani' },
  { id: 3, title: 'Es batu 4 kg', category: 'Bahan baku', amount: 32000, date: '24 Nov 2026', staff: 'Rani' },
  { id: 4, title: 'Gas LPG 3 kg', category: 'Operasional', amount: 22000, date: '24 Nov 2026', staff: 'Bagas' },
];
const categories = ['Bahan baku', 'Kemasan', 'Operasional', 'Gaji', 'Lain-lain'];
const rupiah = (value) => `Rp${value.toLocaleString('id-ID')}`;

export default function AdminPengeluaran() {
  const [expenses, setExpenses] = useState(initialExpenses);
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Bahan baku');
  const [message, setMessage] = useState('');
  const totalToday = useMemo(() => expenses.reduce((sum, item) => sum + item.amount, 0), [expenses]);
  const visibleExpenses = expenses.filter((item) =>
    (categoryFilter === 'Semua' || item.category === categoryFilter)
      && `${item.title} ${item.staff}`.toLowerCase().includes(search.toLowerCase())
  );

  const submitExpense = (event) => {
    event.preventDefault();
    const value = Number(amount);
    if (!description.trim() || !Number.isFinite(value) || value <= 0) {
      setMessage('Isi deskripsi dan nominal yang valid terlebih dahulu.');
      return;
    }
    setExpenses((current) => [{ id: Date.now(), title: description.trim(), category, amount: value, date: '24 Nov 2026', staff: 'Owner' }, ...current]);
    setDescription('');
    setAmount('');
    setMessage('Pengeluaran berhasil dicatat.');
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Pengeluaran" subtitle="Catat dan tinjau biaya harian dari semua staff." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={submitExpense} className="lg:col-span-2 bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
          <h2 className="text-xl font-bold text-brand-maroon font-display mb-6">Catat pengeluaran</h2>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Deskripsi</label>
          <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Contoh: Beli susu UHT 12 liter" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm mb-5 focus:outline-none focus:ring-2 focus:ring-brand-orange" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            <div><label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Nominal (Rp)</label><input type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="216000" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm font-mono" /></div>
            <div><label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Tanggal</label><input type="date" defaultValue="2026-11-24" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm text-brand-maroon" /></div>
          </div>
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Kategori</p>
          <div className="flex flex-wrap gap-2 mb-6">{categories.map((item) => <button type="button" key={item} onClick={() => setCategory(item)} className={`px-3 py-2 rounded-full text-xs font-bold border-2 border-brand-maroon ${category === item ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{item}</button>)}</div>
          <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-xl p-3 flex gap-2 mb-6">
            <AlertTriangle size={17} className="text-brand-orange shrink-0 mt-0.5" />
            <p className="text-xs text-brand-maroon">Pembelian bahan baku dan kemasan sudah diperhitungkan dalam HPP; hindari menghitung biaya yang sama dua kali.</p>
          </div>
          <button type="submit" className="w-full bg-brand-orange text-white font-bold py-3 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] flex items-center justify-center gap-2"><Plus size={18} /> Simpan pengeluaran</button>
          {message && <p role="status" className={`mt-3 text-center text-sm font-bold ${message.startsWith('Pengeluaran') ? 'text-green-700' : 'text-brand-orange'}`}>{message}</p>}
        </form>

        <aside className="space-y-6">
          <div className="bg-brand-orange text-brand-maroon rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-xs font-bold uppercase tracking-wide">Total pengeluaran hari ini</p><p className="text-3xl font-extrabold font-display mt-2">{rupiah(totalToday)}</p><p className="text-xs mt-1">{expenses.length} catatan · dari semua staff</p>
          </div>
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Ringkasan kategori</h3>
            <div className="space-y-3">{categories.map((item) => {
              const sum = expenses.filter((expense) => expense.category === item).reduce((total, expense) => total + expense.amount, 0);
              return <div key={item} className="flex justify-between text-sm"><span className="text-gray-600">{item}</span><span className="font-mono font-bold text-brand-maroon">{rupiah(sum)}</span></div>;
            })}</div>
          </div>
        </aside>
      </div>

      <section className="mt-6 bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div><h2 className="text-xl font-bold text-brand-maroon font-display">Catatan pengeluaran</h2><p className="text-xs text-gray-500 mt-1">Daftar pengeluaran semua staff.</p></div>
          <label className="flex items-center gap-2 border-2 border-brand-maroon rounded-xl px-3 py-2"><Search size={16} className="text-gray-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari pengeluaran..." className="outline-none text-sm w-full md:w-52" /></label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-4">
          {['Semua', ...categories].map((item) => <button key={item} onClick={() => setCategoryFilter(item)} className={`px-3 py-1.5 rounded-full text-xs font-bold border-2 border-brand-maroon whitespace-nowrap ${categoryFilter === item ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{item}</button>)}
        </div>
        <div className="space-y-3">{visibleExpenses.map((item) => (
          <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3 last:border-0">
            <div><p className="font-bold text-sm text-brand-maroon">{item.title}</p><p className="text-xs text-gray-500 mt-1">{item.category} · {item.date} · dicatat {item.staff}</p></div>
            <p className="font-mono font-bold text-brand-maroon">{rupiah(item.amount)}</p>
          </div>
        ))}{!visibleExpenses.length && <p className="text-center py-6 text-sm text-gray-500">Tidak ada catatan yang cocok.</p>}</div>
      </section>
    </div>
  );
}
