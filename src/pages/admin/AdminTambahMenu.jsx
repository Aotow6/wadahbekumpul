import React, { useEffect, useMemo, useState } from 'react';
import { Plus, CheckCircle2, Check, Trash2, Search } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../utils/api';
import CurrentDate from '../../components/CurrentDate';

const formatRupiah = (value) => `Rp${Math.round(value || 0).toLocaleString('id-ID')}`;

const getCost = (item) => {
  const price = Number(item.ingredient.unit_price);
  const usage = Number(item.usage);
  if (!Number.isFinite(price) || price <= 0 || !usage) return 0;
  return price * usage;
};

export default function AdminTambahMenu() {
  const [activeCategory, setActiveCategory] = useState('Kopi');
  const [menuCategory, setMenuCategory] = useState('');
  const [menuCategories, setMenuCategories] = useState([]);
  const [newCategory, setNewCategory] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [itemType, setItemType] = useState('menu');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const menuId = searchParams.get('menuId');
  const addonId = searchParams.get('addonId');
  const [menuName, setMenuName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [resepData, setResepData] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const categories = useMemo(() => [...new Set(menuCategories)], [menuCategories]);
  const totalHpp = useMemo(() => resepData.reduce((total, item) => total + getCost(item), 0), [resepData]);
  const price = Number(sellingPrice) || 0;
  const validPrice = sellingPrice !== '' && Number.isFinite(Number(sellingPrice))
    && (itemType === 'addon' ? price >= 0 : price > 0);
  const grossProfit = price - totalHpp;
  const margin = price > 0 ? (grossProfit / price) * 100 : 0;
  const completeName = menuName.trim().length >= 2;
  const selectedMenuCategory = newCategory.trim() || activeCategory;
  const completeRecipe = resepData.length > 0 && resepData.every((item) =>
    item.ingredient.unit_price != null && Number(item.usage) > 0
  );

  useEffect(() => {
    let active = true;
    const itemPath = menuId ? `/menus/${menuId}` : addonId ? `/addons/${addonId}` : null;

    Promise.all([
      api('/ingredients'),
      api('/menus'),
      itemPath ? api(itemPath) : Promise.resolve(null),
    ])
      .then(([loadedIngredients, menus, existingItem]) => {
        if (!active) return;
        const loadedCategories = [...new Set(menus.map((menu) => menu.category).filter(Boolean))];
        setIngredients(loadedIngredients);
        setMenuCategories(loadedCategories);

        if (existingItem) {
          setItemType(addonId ? 'addon' : 'menu');
          setMenuName(existingItem.name);
          setSellingPrice(String(existingItem.price));
          if (addonId) {
            setMenuCategory(existingItem.menu_category || '');
          } else {
            setActiveCategory(existingItem.category);
          }
          const ingredientById = new Map(loadedIngredients.map((ingredient) => [ingredient.id, ingredient]));
          setResepData(existingItem.recipe.map((recipe) => {
            const ingredient = ingredientById.get(recipe.ingredient_id);
            if (!ingredient) throw new Error(`Bahan resep ${recipe.name} tidak lagi tersedia.`);
            return {
              id: ingredient.id,
              ingredient_id: ingredient.id,
              ingredient,
              usage: String(recipe.qty),
            };
          }));
        } else {
          setItemType(searchParams.get('type') === 'addon' ? 'addon' : 'menu');
          setActiveCategory(loadedCategories[0] || 'Kopi');
          setMenuCategory(loadedCategories[0] || '');
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });

    return () => {
      active = false;
    };
  }, [addonId, menuId, searchParams]);

  const removeRecipe = (id) => {
    setResepData((items) => items.filter((item) => item.id !== id));
  };

  const addRecipe = (ingredient) => {
    if (resepData.some((item) => item.ingredient_id === ingredient.id)) return;
    setResepData((items) => [...items, {
      id: ingredient.id,
      ingredient_id: ingredient.id,
      ingredient,
      usage: '',
    }]);
    setSearch('');
  };

  const availableIngredients = ingredients.filter((ingredient) =>
    !resepData.some((item) => item.ingredient_id === ingredient.id)
      && ingredient.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const resetForm = () => {
    setMenuName('');
    setSellingPrice('');
    setActiveCategory(categories[0] || '');
    setMenuCategory(categories[0] || '');
    setNewCategory('');
    setShowNewCategory(false);
    setResepData([]);
    setSearch('');
  };

  const saveMenu = async () => {
    if (!completeName || !validPrice || !completeRecipe || saving) return;
    if (itemType === 'menu' && !selectedMenuCategory.trim()) return;
    if (itemType === 'addon' && !menuCategory) return;
    setSaving(true);
    setSaveError('');
    try {
      const body = itemType === 'addon'
        ? {
          name: menuName.trim(),
          price,
          menu_category: menuCategory,
          recipe: resepData.map(({ ingredient_id, usage }) => ({
            ingredient_id,
            qty: Number(usage),
          })),
        }
        : {
          name: menuName.trim(),
          price,
          category: selectedMenuCategory.trim(),
          is_cup: true,
          recipe: resepData.map(({ ingredient_id, usage }) => ({
            ingredient_id,
            qty: Number(usage),
            role: 'utama',
          })),
        };
      if (addonId) {
        await api(`/addons/${addonId}`, { method: 'PUT', body });
      } else if (menuId) {
        await api(`/menus/${menuId}`, { method: 'PATCH', body });
      } else {
        await api(itemType === 'addon' ? '/addons' : '/menus', {
          method: 'POST',
          body,
        });
      }
      navigate('/admin/daftar-menu');
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-brand-maroon font-display">
            {menuId || addonId ? 'Lengkapi resep & HPP' : 'Tambah menu & hitung HPP'}
          </h1>
          <p className="text-gray-500 mt-1 font-sans">Pilih bahan baku, atur takarannya, lalu HPP dan margin dihitung otomatis.</p>
        </div>
        <div className="flex items-center gap-2 border-2 border-brand-maroon bg-white px-4 py-2 rounded-full w-fit">
          <CurrentDate className="text-sm font-bold text-brand-maroon" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* KOLOM KIRI (Form & Resep) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* KARTU INFO MENU */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl font-bold text-brand-maroon font-display mb-6">Info {itemType === 'addon' ? 'Add-on' : 'menu'}</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">Nama {itemType === 'addon' ? 'Add-on' : 'menu'}</label>
                <input
                  type="text"
                  value={menuName}
                  onChange={(event) => setMenuName(event.target.value)}
                  className="w-full border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm font-sans focus:outline-none focus:ring-2 focus:ring-brand-orange"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">{itemType === 'addon' ? 'Harga Add-on' : 'Harga jual'}</label>
                <input
                  type="number"
                  min={itemType === 'addon' ? '0' : '1'}
                  step="100"
                  value={sellingPrice}
                  onChange={(event) => setSellingPrice(event.target.value)}
                  className="w-full border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-orange"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">Jenis item</label>
              <div className="mb-4 flex gap-2">
                {[
                  { value: 'menu', label: 'Menu' },
                  { value: 'addon', label: 'Add-on' },
                ].map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    disabled={Boolean(menuId || addonId)}
                    onClick={() => setItemType(type.value)}
                    className={`rounded-full border-2 border-brand-maroon px-5 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                      itemType === type.value ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
              {itemType === 'menu' ? (
                <>
                  <label className="mb-2 block text-[10px] font-bold uppercase tracking-wide text-gray-500">Kategori menu</label>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => { setActiveCategory(cat); setNewCategory(''); setShowNewCategory(false); }}
                        className={`rounded-full border-2 border-brand-maroon px-5 py-2 text-sm font-bold transition-colors ${
                          !newCategory && activeCategory === cat ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => { setShowNewCategory((shown) => !shown); setNewCategory(''); }}
                      className={`rounded-full border-2 border-brand-maroon px-5 py-2 text-sm font-bold transition-colors ${
                        showNewCategory ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                      }`}
                    >
                      + Kategori baru
                    </button>
                  </div>
                  {showNewCategory && (
                    <input
                      value={newCategory}
                      maxLength={50}
                      onChange={(event) => setNewCategory(event.target.value)}
                      placeholder="Nama kategori baru"
                      className="mt-3 w-full rounded-xl border-2 border-brand-maroon px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange"
                    />
                  )}
                </>
              ) : (
                <>
                  <label className="block text-[10px] font-bold uppercase tracking-wide text-gray-500">Kategori menu yang memakai Add-on</label>
                  <select
                    value={menuCategory}
                    onChange={(event) => setMenuCategory(event.target.value)}
                    disabled={!categories.length}
                    className="mt-2 w-full rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm text-brand-maroon disabled:bg-gray-100"
                  >
                    <option value="">Pilih kategori menu</option>
                    {[...new Set([...categories, menuCategory].filter(Boolean))].map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs text-gray-500">
                    {categories.length
                      ? 'Add-on hanya ditampilkan pada menu dengan kategori ini.'
                      : 'Tambahkan menu terlebih dahulu agar kategori tersedia untuk Add-on.'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* KARTU RESEP PER CUP */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-brand-maroon font-display">{itemType === 'addon' ? 'Komposisi Add-on' : 'Resep per porsi'}</h2>
              {itemType === 'menu' && <span className="text-[10px] font-bold text-brand-maroon bg-[#EBDCA4] border border-brand-maroon px-3 py-1 rounded-full">1 MENU = 1 PORSI</span>}
            </div>

            <label className="flex items-center gap-2 border-2 border-brand-maroon rounded-xl px-3 py-2.5 mb-2">
              <Search size={17} className="text-gray-400 shrink-0" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari bahan untuk resep..." className="w-full outline-none text-sm" />
            </label>
            {search.trim() && (
              <div className="mb-4 max-h-48 overflow-y-auto rounded-xl border border-gray-200">
                {availableIngredients.map((ingredient) => (
                  <button type="button" key={ingredient.id} onClick={() => addRecipe(ingredient)} className="flex w-full items-center justify-between border-b border-gray-100 px-4 py-3 text-left last:border-0 hover:bg-[#FDF8E8]">
                    <span><span className="block text-sm font-bold text-brand-maroon">{ingredient.name}</span><span className="text-xs text-gray-500">{ingredient.pack_size ? `${Number(ingredient.pack_size).toLocaleString('id-ID')} ${ingredient.unit} / kemasan` : 'Isi kemasan belum diatur'}</span></span>
                    <span className="text-right text-xs font-mono text-brand-maroon">{ingredient.unit_price == null ? 'Harga belum lengkap' : `${formatRupiah(ingredient.unit_price)} / ${ingredient.unit}`}</span>
                  </button>
                ))}
                {!availableIngredients.length && <p className="px-4 py-3 text-sm text-gray-500">Bahan tidak ditemukan atau sudah ditambahkan.</p>}
              </div>
            )}
            {loadError && <p role="alert" className="mb-4 text-sm text-red-700">{loadError} <Link to="/admin/daftar-bahan" className="font-bold underline">Kelola bahan</Link></p>}
            {!loadError && ingredients.length === 0 && <p className="mb-4 rounded-xl bg-[#FDF8E8] p-3 text-sm text-gray-600">Belum ada bahan. Tambahkan di <Link to="/admin/daftar-bahan" className="font-bold text-brand-maroon underline">Daftar Bahan</Link> atau catat pembelian melalui Pengeluaran.</p>}

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[500px]">
                <thead>
                  <tr className="text-[9px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200">
                    <th className="pb-3 w-[35%]">Bahan</th>
                    <th className="pb-3 w-[20%]">Harga / Kemasan</th>
                    <th className="pb-3 w-[20%]">Takaran</th>
                    <th className="pb-3 text-right">Biaya</th>
                  </tr>
                </thead>
                <tbody>
                  {resepData.map((item) => (
                    <tr key={item.id} className="border-b border-gray-100 last:border-0">
                      <td className="py-3 pr-2"><p className="text-xs font-bold text-brand-maroon">{item.ingredient.name}</p><p className="text-[10px] text-gray-500">{Number(item.ingredient.pack_size || 0).toLocaleString('id-ID')} {item.ingredient.unit} / kemasan</p></td>
                      <td className="py-3 pr-2 text-xs font-mono text-brand-maroon">{item.ingredient.purchase_price == null ? 'Belum diisi' : formatRupiah(item.ingredient.purchase_price)}</td>
                      <td className="py-3 pr-2">
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={item.usage}
                          onChange={(event) => setResepData((items) => items.map((recipe) => recipe.id === item.id ? { ...recipe, usage: event.target.value } : recipe))}
                          placeholder={`Takaran ${item.ingredient.unit}`}
                          className="w-full border-2 border-brand-maroon rounded-lg px-2 py-1.5 text-xs font-mono text-center bg-[#FDF8E8]"
                        />
                        <span className="mt-1 block text-center text-[10px] text-gray-500">{item.ingredient.unit}</span>
                      </td>
                      <td className="py-3 text-right font-mono text-sm font-medium text-brand-maroon">
                        <div className="flex items-center justify-end gap-2">
                          <span>{formatRupiah(getCost(item))}</span>
                          <button
                            type="button"
                            onClick={() => removeRecipe(item.id)}
                            title="Hapus bahan"
                            aria-label={`Hapus ${item.name || 'bahan'}`}
                            className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {resepData.length === 0 && (
                    <tr>
                      <td colSpan="4" className="py-8 text-center text-sm text-gray-400">Cari bahan di atas untuk menambahkannya ke resep.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center mt-6">
              <Link to="/admin/daftar-bahan" className="flex items-center gap-1 text-sm font-bold text-brand-maroon hover:underline"><Plus size={16} /> Kelola daftar bahan</Link>
              <div className="text-right">
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wide mr-2">TOTAL HPP</span>
                <span className="text-xl font-extrabold font-display text-brand-maroon">{formatRupiah(totalHpp)}</span>
              </div>
            </div>
          </div>

        </div>

        {/* KOLOM KANAN (Preview HPP & Simpan) */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* KARTU HPP PER CUP (Maroon) */}
          <div className="bg-brand-maroon text-white rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-2 text-gray-300">HPP PER {itemType === 'addon' ? 'ADD-ON' : 'MENU'}</p>
            <h2 className="text-4xl font-extrabold font-display mb-6">{formatRupiah(totalHpp)}</h2>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[10px] text-gray-300 mb-1">Harga jual</p>
                <p className="font-mono text-sm">{formatRupiah(price)}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[10px] text-gray-300 mb-1">Laba kotor / {itemType === 'addon' ? 'Add-on' : 'menu'}</p>
                <p className="font-mono text-sm text-brand-orange">{formatRupiah(grossProfit)}</p>
              </div>
            </div>

            <div className="mb-2 flex justify-between text-sm font-bold">
              <span>Margin</span>
              <span>{margin.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%</span>
            </div>
            <div className="w-full h-2 bg-gray-600 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-brand-orange" style={{ width: `${Math.min(100, Math.max(0, margin))}%` }}></div>
            </div>
            
            <span className={`text-[10px] font-bold px-3 py-1 rounded-full w-fit ${completeRecipe ? 'text-brand-maroon bg-[#EBDCA4]' : 'text-brand-orange bg-white'}`}>
              {completeRecipe ? 'RESEP LENGKAP' : 'RESEP BELUM LENGKAP'}
            </span>
          </div>

          {/* KARTU SEBELUM DISIMPAN */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sebelum disimpan</h3>
            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className={completeName && validPrice ? 'text-green-600' : 'text-gray-300'} /> Nama dan harga {itemType === 'addon' ? 'Add-on' : 'jual'} terisi
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className={resepData.length > 0 ? 'text-green-600' : 'text-gray-300'} /> {resepData.length} bahan sudah masuk resep
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className={completeRecipe ? 'text-green-600' : 'text-gray-300'} /> Takaran dan isi kemasan terisi
              </div>
            </div>
          </div>

          {/* TOMBOL AKSI */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={saveMenu}
              disabled={!completeName || !validPrice || !completeRecipe || saving
                || (itemType === 'menu' && !selectedMenuCategory.trim())
                || (itemType === 'addon' && !menuCategory)}
              className="w-full bg-brand-orange text-white font-bold text-lg py-3.5 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 size={20} /> {saving ? 'Menyimpan...' : `Simpan ${itemType === 'addon' ? 'Add-on' : 'menu'}`}
            </button>
            {saveError && <p role="alert" className="text-center text-sm text-red-700">{saveError}</p>}
            <button type="button" onClick={resetForm} className="w-full text-sm font-bold text-gray-500 hover:text-brand-maroon transition-colors">
              Batal
            </button>
            <p className="text-[10px] text-center text-gray-400">
              {itemType === 'addon' ? 'Add-on dengan resep tercatat untuk HPP dan pemakaian bahan.' : 'Menu yang disimpan langsung muncul di Kasir.'}
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}