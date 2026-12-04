import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import PageHeader from '../../components/PageHeader';
import { api } from '../../utils/api';

const units = [
  { value: 'gram', label: 'gram (g)' },
  { value: 'ml', label: 'mililiter (ml)' },
  { value: 'pcs', label: 'pcs' },
];
const emptyForm = { name: '', unit: 'gram', purchase_price: '', pack_size: '' };
const money = (value) => `Rp${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;

export default function AdminDaftarBahan() {
  const [ingredients, setIngredients] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadIngredients = async () => {
    try {
      setIngredients(await api('/ingredients'));
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api('/ingredients')
      .then(setIngredients)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const visibleIngredients = ingredients.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const startEdit = (item) => {
    setEditing(item.id);
    setForm({
      name: item.name,
      unit: item.unit,
      purchase_price: item.purchase_price == null ? '' : String(item.purchase_price),
      pack_size: item.pack_size == null ? '' : String(item.pack_size),
    });
    setMessage('');
  };

  const resetForm = () => {
    setEditing(null);
    setForm(emptyForm);
  };

  const saveIngredient = async (event) => {
    event.preventDefault();
    const body = {
      name: form.name.trim(),
      purchase_price: form.purchase_price === '' ? null : Number(form.purchase_price),
      pack_size: form.pack_size === '' ? null : Number(form.pack_size),
    };
    if (!editing) body.unit = form.unit;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api(editing ? `/ingredients/${editing}` : '/ingredients', {
        method: editing ? 'PATCH' : 'POST',
        body,
      });
      if (!await loadIngredients()) return;
      resetForm();
      setMessage(editing ? 'Bahan berhasil diperbarui.' : 'Bahan berhasil ditambahkan.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeIngredient = async (item) => {
    if (!window.confirm(`Nonaktifkan ${item.name}? Bahan tidak akan muncul saat membuat resep.`)) return;
    setError('');
    setMessage('');
    try {
      await api(`/ingredients/${item.id}`, { method: 'PATCH', body: { is_active: false } });
      if (!await loadIngredients()) return;
      if (editing === item.id) resetForm();
      setMessage(`${item.name} berhasil dinonaktifkan.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Daftar bahan" subtitle="Kelola bahan baku dan kemasan beserta harga dan isi per kemasan." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={saveIngredient} className="lg:col-span-1 h-fit bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <h2 className="text-xl font-bold text-brand-maroon font-display mb-5">{editing ? 'Edit bahan' : 'Tambah bahan'}</h2>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Nama bahan</label>
          <input required minLength="2" maxLength="100" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Contoh: Susu UHT" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-brand-orange" />

          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Satuan isi kemasan</label>
          <select required disabled={Boolean(editing)} value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm mb-4 disabled:bg-gray-100">
            {units.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
          </select>

          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Harga per kemasan (Rp)</label>
          <input required type="number" min="0" step="1" value={form.purchase_price} onChange={(event) => setForm({ ...form, purchase_price: event.target.value })} placeholder="Contoh: 19000" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm font-mono mb-4" />

          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Total isi per kemasan</label>
          <input required type="number" min="0.001" step="any" value={form.pack_size} onChange={(event) => setForm({ ...form, pack_size: event.target.value })} placeholder="Contoh: 1000" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-3 text-sm font-mono mb-5" />

          {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
          {message && <p role="status" className="mb-3 text-sm text-green-700">{message}</p>}
          <div className="flex gap-2">
            {editing && <button type="button" onClick={resetForm} className="flex-1 border-2 border-brand-maroon rounded-xl py-3 font-bold text-brand-maroon">Batal</button>}
            <button
              type="submit"
              disabled={saving}
              className={`${editing ? 'flex-[1.4] text-sm' : 'flex-1'} min-w-0 bg-brand-orange text-white font-bold py-3 px-2 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50`}
            >
              {!editing && <Plus size={18} />} {saving ? 'Menyimpan...' : editing ? 'Simpan perubahan' : 'Tambah bahan'}
            </button>
          </div>
        </form>

        <section className="lg:col-span-2 bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div><h2 className="text-xl font-bold text-brand-maroon font-display">Bahan terdaftar</h2><p className="text-xs text-gray-500 mt-1">{ingredients.length} bahan aktif</p></div>
            <label className="flex items-center gap-2 border-2 border-brand-maroon rounded-xl px-3 py-2"><Search size={16} className="text-gray-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari bahan..." className="outline-none text-sm w-full sm:w-44" /></label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead><tr className="border-b border-gray-200 text-[10px] uppercase tracking-wide text-gray-500"><th className="pb-3">Nama bahan</th><th className="pb-3">Harga / kemasan</th><th className="pb-3">Isi kemasan</th><th className="pb-3">Biaya / satuan</th><th className="pb-3 text-right">Aksi</th></tr></thead>
              <tbody>
                {visibleIngredients.map((item) => (
                  <tr key={item.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-4 pr-3"><p className="font-bold text-sm text-brand-maroon">{item.name}</p><p className="text-xs text-gray-500">{item.unit}</p></td>
                    <td className="py-4 font-mono text-sm text-brand-maroon">{item.purchase_price == null ? 'Belum diisi' : money(item.purchase_price)}</td>
                    <td className="py-4 font-mono text-sm text-brand-maroon">{item.pack_size == null ? 'Belum diisi' : `${Number(item.pack_size).toLocaleString('id-ID')} ${item.unit}`}</td>
                    <td className="py-4 font-mono text-sm text-brand-maroon">{item.unit_price == null ? '-' : `${money(item.unit_price)} / ${item.unit}`}</td>
                    <td className="py-4"><div className="flex justify-end gap-1">
                      <button type="button" onClick={() => startEdit(item)} aria-label={`Edit ${item.name}`} className="rounded-lg p-2 text-gray-500 hover:bg-[#FCEAE8] hover:text-brand-orange"><Pencil size={16} /></button>
                      <button type="button" onClick={() => removeIngredient(item)} aria-label={`Hapus ${item.name}`} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && !visibleIngredients.length && <p className="py-8 text-center text-sm text-gray-500">{search ? 'Bahan tidak ditemukan.' : 'Belum ada bahan. Tambahkan bahan atau catat pembelian melalui Pengeluaran.'}</p>}
            {loading && <p className="py-8 text-center text-sm text-gray-500">Memuat daftar bahan...</p>}
            {error && !ingredients.length && <p role="alert" className="py-3 text-center text-sm text-red-700">{error}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
