import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Coffee, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from '../../components/Modal';
import { api } from '../../utils/api';
import { formatDate, getTodayDate } from '../../utils/dates';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

export default function AdminDaftarMenu() {
  const [activeFilter, setActiveFilter] = useState('Semua menu');
  const [menuData, setMenuData] = useState([]);
  const [addonData, setAddonData] = useState([]);
  const [editingMenu, setEditingMenu] = useState(null);
  const [deletingMenu, setDeletingMenu] = useState(null);
  const [form, setForm] = useState({ name: '', price: '', hpp: '', category: 'Kopi' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/menus'), api('/addons')])
      .then(([menus, addons]) => {
        setMenuData(menus);
        setAddonData(addons);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const items = useMemo(() => [
    ...menuData.map((item) => ({ ...item, itemType: 'menu' })),
    ...addonData.map((item) => ({ ...item, itemType: 'addon' })),
  ], [addonData, menuData]);
  const filters = useMemo(() => [
    'Semua menu',
    ...new Set(menuData.map((menu) => menu.category).filter(Boolean)),
    'Add-on',
    'Belum lengkap',
  ], [menuData]);
  const filteredMenu = useMemo(() => items.filter((item) => {
    if (activeFilter === 'Semua menu') return true;
    if (activeFilter === 'Belum lengkap') return item.hpp === null;
    if (activeFilter === 'Add-on') return item.itemType === 'addon';
    return item.itemType === 'menu' && item.category === activeFilter;
  }), [activeFilter, items]);

  const editMenu = (menu) => {
    setEditingMenu(menu);
    setForm({ name: menu.name, price: String(menu.price), hpp: menu.hpp === null ? '' : String(menu.hpp), category: menu.category });
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    const updatedMenu = {
      ...editingMenu,
      name: form.name.trim(),
      price: Number(form.price),
      category: form.category,
    };
    setSaving(true);
    setError('');
    try {
      await api(`/menus/${editingMenu.id}`, {
        method: 'PATCH',
        body: { name: updatedMenu.name, price: updatedMenu.price, category: updatedMenu.category },
      });
      setMenuData((menus) => menus.map((menu) => menu.id === editingMenu.id ? updatedMenu : menu));
      setEditingMenu(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteMenu = async () => {
    setSaving(true);
    setError('');
    try {
      await api(`/menus/${deletingMenu.id}`, { method: 'PATCH', body: { is_active: false } });
      setMenuData((menus) => menus.filter((menu) => menu.id !== deletingMenu.id));
      setDeletingMenu(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <header className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-brand-maroon">Daftar menu</h1>
          <p className="mt-1 text-gray-500">Harga jual, HPP, dan margin tiap menu. Hanya Admin yang bisa melihat dan mengubah.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/tambah-menu" className="flex items-center gap-2 rounded-xl border-2 border-brand-maroon bg-brand-orange px-5 py-2.5 font-bold text-white shadow-[2px_2px_0px_#3E1A2B]">
            <Plus size={18} /> Tambah menu
          </Link>
          <Link to="/admin/tambah-menu?type=addon" className="flex items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-5 py-2.5 font-bold text-brand-maroon shadow-[2px_2px_0px_#3E1A2B]">
            <Plus size={18} /> Tambah Add-on
          </Link>
          <div className="hidden items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 md:flex">
            <Calendar size={16} className="text-brand-maroon" /><span className="text-sm font-bold text-brand-maroon">{formatDate(getTodayDate())}</span>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mb-3 flex gap-2 overflow-x-auto pb-3">
        {filters.map((filter) => (
          <button key={filter} type="button" onClick={() => setActiveFilter(filter)} className={`whitespace-nowrap rounded-full border-2 border-brand-maroon px-5 py-2 text-sm font-bold ${activeFilter === filter ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'}`}>
            {filter}
          </button>
        ))}
      </div>

      <section className="rounded-3xl border-2 border-brand-maroon bg-white p-2 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-gray-100 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                <th className="w-[30%] p-4 pl-6">Menu</th><th className="w-[15%] p-4">Harga jual</th><th className="w-[15%] p-4">HPP</th><th className="w-[25%] p-4">Margin</th><th className="w-[10%] p-4 text-center">Resep</th><th className="w-[5%] p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredMenu.map((menu) => {
                const margin = menu.hpp === null || !menu.price ? null : ((menu.price - menu.hpp) / menu.price) * 100;
                const recipeUrl = menu.itemType === 'addon'
                  ? `/admin/tambah-menu?addonId=${menu.id}`
                  : `/admin/tambah-menu?menuId=${menu.id}`;
                return (
                  <tr key={`${menu.itemType}-${menu.id}`} className={`border-b border-gray-100 last:border-0 ${margin === null ? 'bg-[#FDF8E8]' : 'hover:bg-gray-50'}`}>
                    <td className="p-4 pl-6">
                      <div className="flex items-center gap-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-maroon bg-[#EBDCA4]"><Coffee size={18} className="text-brand-maroon opacity-70" /></div>
                        <div>
                          <p className="text-sm font-bold text-brand-maroon">{menu.name}</p>
                          <p className="text-[10px] font-medium text-gray-500">
                            {menu.itemType === 'addon' ? `Add-on · ${menu.menu_category || 'Kategori belum dipilih'}` : menu.category}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 font-mono text-sm text-brand-maroon">{money(menu.price)}</td>
                    <td className="p-4 font-mono text-sm text-brand-maroon">{menu.hpp === null ? '-' : money(menu.hpp)}</td>
                    <td className="p-4">
                      {margin === null ? <span className="text-[10px] italic text-gray-400">Belum bisa dihitung</span> : (
                        <div className="flex items-center gap-3">
                          <div className="relative h-2 w-24 overflow-hidden rounded-full border border-brand-maroon bg-[#EBDCA4]">
                            <div className={`h-full ${margin < 60 ? 'bg-brand-orange' : 'bg-brand-maroon'}`} style={{ width: `${Math.min(100, Math.max(0, margin))}%` }} />
                          </div>
                          <span className="w-12 font-mono text-[11px] font-medium text-brand-maroon">{margin.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%</span>
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      <Link
                        to={recipeUrl}
                        aria-label={`Lengkapi resep ${menu.name}`}
                        title="Buka resep dan HPP"
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1.5 text-[9px] font-bold hover:shadow-[2px_2px_0px_#3E1A2B] ${menu.hpp !== null ? 'border-brand-maroon bg-white text-brand-maroon' : 'border-brand-orange bg-white text-brand-orange'}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${menu.hpp !== null ? 'bg-brand-maroon' : 'bg-brand-orange'}`} />{menu.hpp !== null ? 'LENGKAP' : 'BELUM LENGKAP'}
                      </Link>
                    </td>
                    <td className="p-4 pr-6">
                      <div className="flex justify-end gap-2">
                        {menu.itemType === 'addon' ? (
                          <Link to={recipeUrl} aria-label={`Edit ${menu.name}`} title="Edit Add-on" className="rounded-lg p-2 text-gray-500 hover:bg-[#FCEAE8] hover:text-brand-orange"><Pencil size={16} /></Link>
                        ) : (
                          <>
                            <button type="button" onClick={() => editMenu(menu)} aria-label={`Edit ${menu.name}`} title="Edit menu" className="rounded-lg p-2 text-gray-500 hover:bg-[#FCEAE8] hover:text-brand-orange"><Pencil size={16} /></button>
                            <button type="button" onClick={() => setDeletingMenu(menu)} aria-label={`Hapus ${menu.name}`} title="Hapus menu" className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {loading && <p className="py-8 text-center text-sm text-gray-500">Memuat daftar menu...</p>}
          {!loading && !filteredMenu.length && <p className="py-8 text-center text-sm text-gray-500">Tidak ada menu pada filter ini.</p>}
        </div>
      </section>

      {editingMenu && (
        <Modal title="Edit menu" description="Perubahan harga dan nama juga dipakai di kasir." onClose={() => setEditingMenu(null)}>
          <form onSubmit={saveEdit} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Nama menu
              <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm font-medium normal-case text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Harga jual
                <input required type="number" min="1" step="1" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 font-mono text-sm text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
              </label>
              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">HPP otomatis
                <input readOnly value={form.hpp} placeholder="Belum ada" className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-gray-100 px-3 py-2.5 font-mono text-sm text-brand-maroon" />
              </label>
            </div>
            <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">Kategori
              <input required maxLength={50} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-3 py-2.5 text-sm text-brand-maroon outline-none focus:ring-2 focus:ring-brand-orange" />
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditingMenu(null)} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
              <button type="submit" disabled={saving} className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan perubahan'}</button>
            </div>
          </form>
        </Modal>
      )}

      {deletingMenu && (
        <Modal title="Hapus menu?" description={`${deletingMenu.name} akan dihapus dari daftar dan kasir.`} onClose={() => setDeletingMenu(null)}>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeletingMenu(null)} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Batal</button>
            <button type="button" disabled={saving} onClick={deleteMenu} className="rounded-xl border-2 border-red-700 bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Hapus menu</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
