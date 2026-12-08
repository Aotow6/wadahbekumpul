import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PageHeader from './PageHeader';
import { Banknote, CheckCircle2, Coffee, Minus, Plus, QrCode, Search, ShoppingCart, Split, X } from 'lucide-react';
import { api } from '../utils/api';
import TransactionReceipt from './TransactionReceipt';

const noteModifiers = [
  { id: 'less-ice', label: 'Less ice', price: 0, kind: 'note' },
  { id: 'more-sugar', label: 'More sugar', price: 0, kind: 'note' },
];
const money = (value) => `Rp${value.toLocaleString('id-ID')}`;

function getModifierCount(line, modifierId) {
  return line.modifiers.find((modifier) => modifier.id === modifierId)?.quantity || 0;
}

function getLineUnitPrice(line) {
  return line.price + line.modifiers.reduce((sum, modifier) => sum + modifier.price * modifier.quantity, 0);
}

function toApiTransactionItem(line) {
  const note = line.modifiers
    .filter((modifier) => modifier.kind === 'note')
    .map((modifier) => modifier.label)
    .join(', ');
  return {
    menu_id: line.menuId,
    qty: line.qty,
    note: note || undefined,
    addons: line.modifiers
      .filter((modifier) => modifier.kind === 'addon')
      .map((modifier) => ({
        addon_id: modifier.addonId,
        qty: modifier.quantity * line.qty,
      })),
  };
}

export default function CashierRegister({ isAdmin = false }) {
  const [menuItems, setMenuItems] = useState([]);
  const [addons, setAddons] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuError, setMenuError] = useState('');
  const [menuRefreshKey, setMenuRefreshKey] = useState(0);
  const [category, setCategory] = useState('Semua');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [selectedLineId, setSelectedLineId] = useState(null);
  const [splittingLineId, setSplittingLineId] = useState(null);
  const [splitQuantity, setSplitQuantity] = useState(1);
  const [nextLineId, setNextLineId] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [savedId, setSavedId] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transactionError, setTransactionError] = useState('');
  const [cartError, setCartError] = useState('');
  const [availability, setAvailability] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState('');
  const [adminShift, setAdminShift] = useState(null);
  const [adminShiftLoading, setAdminShiftLoading] = useState(isAdmin);
  const [adminShiftSaving, setAdminShiftSaving] = useState(false);
  const [adminShiftError, setAdminShiftError] = useState('');
  const staffName = isAdmin ? 'Owner' : (sessionStorage.getItem('wadah.staffName') || 'Rani');

  useEffect(() => {
    let active = true;

    Promise.all([api('/menus'), api('/addons')])
      .then(([menus, menuAddons]) => {
        if (!active) return;
        setMenuItems(menus.map((menu) => ({ ...menu, price: Number(menu.price) })));
        setAddons(menuAddons.map((addon) => ({ ...addon, price: Number(addon.price) })));
      })
      .catch((err) => {
        if (active) setMenuError(err.message);
      })
      .finally(() => {
        if (active) setLoadingMenu(false);
      });

    return () => {
      active = false;
    };
  }, [menuRefreshKey]);

  // Kalau ketersediaan gagal dimuat, server tetap menolak pesanan yang melebihi stok.
  const refreshAvailability = useCallback(async () => {
    try {
      setAvailability(await api('/inventory/availability'));
      setAvailabilityError('');
    } catch (err) {
      setAvailabilityError(err.message);
    } finally {
      setAvailabilityLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAvailability();
  }, [refreshAvailability, menuRefreshKey]);

  const loadAdminShift = useCallback(async () => {
    try {
      setAdminShift(await api('/shifts/current'));
      setAdminShiftError('');
    } catch (err) {
      setAdminShiftError(err.message);
    } finally {
      setAdminShiftLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadAdminShift();
  }, [isAdmin, loadAdminShift]);

  const retryAdminShiftLoad = () => {
    setAdminShiftLoading(true);
    setAdminShiftError('');
    loadAdminShift();
  };

  const startAdminShift = async () => {
    setAdminShiftSaving(true);
    setAdminShiftError('');
    try {
      setAdminShift(await api('/shifts/start', { method: 'POST', body: {} }));
    } catch (err) {
      setAdminShiftError(err.message);
    } finally {
      setAdminShiftSaving(false);
    }
  };

  const endAdminShift = async () => {
    if (cart.length || saving) return;
    setAdminShiftSaving(true);
    setAdminShiftError('');
    try {
      await api('/shifts/end', { method: 'POST' });
      setAdminShift(null);
    } catch (err) {
      setAdminShiftError(err.message);
    } finally {
      setAdminShiftSaving(false);
    }
  };

  const cashierReady = !isAdmin || (!adminShiftLoading && Boolean(adminShift));

  const stockById = useMemo(
    () => new Map((availability?.stock || []).map((row) => [row.ingredient_id, row])),
    [availability]
  );
  const availabilityReady = Boolean(availability) && !availabilityLoading && !availabilityError;
  const menuNeeds = useMemo(
    () => new Map((availability?.menus || []).map((row) => [row.menu_id, row.requires])),
    [availability]
  );
  const addonNeeds = useMemo(
    () => new Map((availability?.addons || []).map((row) => [row.addon_id, row.requires])),
    [availability]
  );

  // Total bahan yang dipakai isi keranjang saat ini
  const cartUsage = useMemo(() => {
    const usage = new Map();
    const add = (requires, times) => {
      (requires || []).forEach((need) => {
        usage.set(need.ingredient_id, (usage.get(need.ingredient_id) || 0) + need.qty * times);
      });
    };
    cart.forEach((line) => {
      add(menuNeeds.get(line.menuId), line.qty);
      line.modifiers
        .filter((modifier) => modifier.kind === 'addon')
        .forEach((modifier) => add(addonNeeds.get(modifier.addonId), modifier.quantity * line.qty));
    });
    return usage;
  }, [cart, menuNeeds, addonNeeds]);

  // Berapa kali lagi kebutuhan ini bisa dipenuhi (stok dikurangi isi keranjang). Infinity = tanpa batas.
  const timesAvailable = (requires, usage = cartUsage) => {
    let max = Infinity;
    (requires || []).forEach((need) => {
      const stock = stockById.get(need.ingredient_id);
      if (!stock || need.qty <= 0) return;
      const left = stock.quantity - (usage.get(need.ingredient_id) || 0);
      max = Math.min(max, Math.max(0, Math.floor((left + 1e-6) / need.qty)));
    });
    return max;
  };
  const noUsage = new Map();
  const menuStockTotal = (menuId) => timesAvailable(menuNeeds.get(menuId), noUsage);
  const menuStockLeft = (menuId) => timesAvailable(menuNeeds.get(menuId));
  const lineNeeds = (line) => [
    ...(menuNeeds.get(line.menuId) || []),
    ...line.modifiers
      .filter((modifier) => modifier.kind === 'addon')
      .flatMap((modifier) => (addonNeeds.get(modifier.addonId) || [])
        .map((need) => ({ ...need, qty: need.qty * modifier.quantity }))),
  ];
  const canAddToLine = (line) => timesAvailable(lineNeeds(line)) >= 1;
  const canAddModifier = (modifier, line) => modifier.kind !== 'addon'
    || timesAvailable((addonNeeds.get(modifier.addonId) || [])
      .map((need) => ({ ...need, qty: need.qty * line.qty }))) >= 1;

  // Bahan yang kebutuhan keranjangnya melebihi stok (mis. stok berkurang karena transaksi lain)
  const overStock = [...cartUsage]
    .filter(([id, used]) => stockById.get(id) && used > stockById.get(id).quantity + 1e-6)
    .map(([id]) => stockById.get(id).name);

  const visibleItems = useMemo(() => menuItems.filter((item) =>
    (category === 'Semua' || item.category === category)
      && item.name.toLowerCase().includes(search.toLowerCase())
  ), [category, menuItems, search]);
  const selectedLine = cart.find((line) => line.lineId === selectedLineId);
  const categories = useMemo(() => [
    'Semua',
    ...new Set(menuItems.map((item) => item.category).filter(Boolean)),
  ], [menuItems]);
  const modifiers = [
    ...addons
      .filter((addon) => selectedLine && addon.menu_category === selectedLine.category)
      .map((addon) => ({
        id: `addon-${addon.id}`,
        addonId: addon.id,
        label: addon.name,
        price: Number(addon.price),
        repeatable: true,
        kind: 'addon',
      })),
    ...noteModifiers,
  ];
  const itemCount = cart.reduce((sum, line) => sum + line.qty, 0);
  const total = cart.reduce((sum, line) => sum + getLineUnitPrice(line) * line.qty, 0);

  const retryMenuLoad = () => {
    setLoadingMenu(true);
    setMenuError('');
    setAvailabilityLoading(true);
    setAvailabilityError('');
    setMenuRefreshKey((current) => current + 1);
  };

  const retryAvailabilityLoad = () => {
    setAvailabilityLoading(true);
    setAvailabilityError('');
    refreshAvailability();
  };

  const addMenuItem = (menu) => {
    if (saving) return;
    if (!cashierReady) {
      setCartError('Mulai shift admin sebelum mencatat pesanan.');
      return;
    }
    if (!availabilityReady) {
      setCartError(availabilityError || 'Menunggu data ketersediaan stok.');
      return;
    }
    if (menuStockLeft(menu.id) < 1) {
      setCartError(`Stok ${menu.name} tidak cukup untuk ditambah lagi.`);
      return;
    }
    setSavedId('');
    setTransactionError('');
    setCartError('');
    const defaultLine = cart.find((line) => line.menuId === menu.id && line.modifiers.length === 0);
    if (defaultLine) {
      if (defaultLine.qty >= 99) {
        setCartError('Jumlah per baris maksimal 99 item.');
        return;
      }
      setCart((current) => current.map((line) => line.lineId === defaultLine.lineId ? { ...line, qty: line.qty + 1 } : line));
      setSelectedLineId(defaultLine.lineId);
      return;
    }
    if (cart.length >= 50) {
      setCartError('Pesanan maksimal terdiri dari 50 baris item.');
      return;
    }

    const newLine = {
      lineId: nextLineId,
      menuId: menu.id,
      name: menu.name,
      price: menu.price,
      category: menu.category,
      qty: 1,
      modifiers: [],
    };
    setNextLineId((current) => current + 1);
    setCart((current) => [...current, newLine]);
    setSelectedLineId(newLine.lineId);
  };

  const adjustProductQuantity = (menu, amount) => {
    if (amount > 0) {
      addMenuItem(menu);
      return;
    }
    const line = cart.find((item) => item.menuId === menu.id && item.lineId === selectedLineId)
      || cart.find((item) => item.menuId === menu.id);
    if (line) updateQuantity(line.lineId, -1);
  };

  const updateQuantity = (lineId, amount) => {
    if (saving) return;
    setSavedId('');
    setTransactionError('');
    setCartError('');
    const currentLine = cart.find((line) => line.lineId === lineId);
    if (!currentLine) return;
    if (amount > 0) {
      if (!cashierReady) {
        setCartError('Mulai shift admin sebelum mencatat pesanan.');
        return;
      }
      if (!availabilityReady) {
        setCartError(availabilityError || 'Menunggu data ketersediaan stok.');
        return;
      }
      if (!canAddToLine(currentLine)) {
        setCartError(`Stok tidak cukup untuk menambah ${currentLine.name}.`);
        return;
      }
    }
    if (amount > 0) {
      const addonLimits = currentLine.modifiers
        .filter((modifier) => modifier.kind === 'addon')
        .map((modifier) => Math.floor(99 / modifier.quantity));
      const maxQuantity = Math.min(99, ...addonLimits);
      if (currentLine.qty + amount > maxQuantity) {
        setCartError('Jumlah item atau tambahannya maksimal 99 per baris.');
        return;
      }
    }
    const updatedCart = cart
      .map((line) => line.lineId === lineId ? { ...line, qty: line.qty + amount } : line)
      .filter((line) => line.qty > 0);
    setCart(updatedCart);
    if (splittingLineId === lineId) {
      const remainingLine = updatedCart.find((line) => line.lineId === lineId);
      if (!remainingLine || remainingLine.qty < 2) {
        setSplittingLineId(null);
        setSplitQuantity(1);
      } else {
        setSplitQuantity((current) => Math.min(current, remainingLine.qty - 1));
      }
    }
    if (!updatedCart.some((line) => line.lineId === selectedLineId)) {
      setSelectedLineId(updatedCart[0]?.lineId ?? null);
    }
  };

  const updateModifier = (modifier) => {
    if (!selectedLine || saving) return;
    setSavedId('');
    setTransactionError('');
    setCartError('');
    const currentModifier = selectedLine.modifiers.find((item) => item.id === modifier.id);
    if (modifier.kind === 'addon' && !availabilityReady) {
      setCartError(availabilityError || 'Menunggu data ketersediaan stok.');
      return;
    }
    if (!canAddModifier(modifier, selectedLine)) {
      setCartError(`Stok ${modifier.label} tidak cukup untuk ${selectedLine.qty} item di baris ini.`);
      return;
    }
    if (modifier.kind === 'addon'
      && ((currentModifier?.quantity || 0) + 1) * selectedLine.qty > 99) {
      setCartError('Jumlah tambahan maksimal 99 per baris.');
      return;
    }
    setCart((current) => current.map((line) => {
      if (line.lineId !== selectedLine.lineId) return line;
      const lineModifier = line.modifiers.find((item) => item.id === modifier.id);
      if (modifier.repeatable) {
        const updatedModifier = lineModifier
          ? { ...lineModifier, quantity: lineModifier.quantity + 1 }
          : {
            id: modifier.id,
            addonId: modifier.addonId,
            kind: modifier.kind,
            label: modifier.label,
            price: modifier.price,
            quantity: 1,
          };
        return {
          ...line,
          modifiers: lineModifier
            ? line.modifiers.map((item) => item.id === modifier.id ? updatedModifier : item)
            : [...line.modifiers, updatedModifier],
        };
      }

      return {
        ...line,
        modifiers: lineModifier
          ? line.modifiers.filter((item) => item.id !== modifier.id)
          : [...line.modifiers, {
            id: modifier.id,
            addonId: modifier.addonId,
            kind: modifier.kind,
            label: modifier.label,
            price: modifier.price,
            quantity: 1,
          }],
      };
    }));
  };

  const beginSplit = (line) => {
    if (line.qty < 2 || saving) return;
    setSelectedLineId(line.lineId);
    setSplitQuantity(1);
    setSplittingLineId(line.lineId);
  };

  const splitItems = (line) => {
    if (saving) return;
    if (cart.length >= 50) {
      setCartError('Pesanan maksimal terdiri dari 50 baris item.');
      return;
    }
    const quantityToSplit = Math.min(splitQuantity, line.qty - 1);
    if (quantityToSplit < 1) return;
    const splitLine = { ...line, lineId: nextLineId, qty: quantityToSplit, modifiers: [] };
    setNextLineId((current) => current + 1);
    setCart((current) => [
      ...current.map((item) => item.lineId === line.lineId ? { ...item, qty: item.qty - quantityToSplit } : item),
      splitLine,
    ]);
    setSelectedLineId(line.lineId);
    setSplittingLineId(null);
    setSplitQuantity(1);
  };

  const removeModifier = (lineId, modifierId) => {
    if (saving) return;
    setSavedId('');
    setTransactionError('');
    setCart((current) => current.map((line) => line.lineId === lineId
      ? { ...line, modifiers: line.modifiers.filter((modifier) => modifier.id !== modifierId) }
      : line));
  };

  const saveTransaction = async () => {
    if (!cart.length || saving) return;
    setSaving(true);
    setSavedId('');
    setTransactionError('');
    try {
      const transaction = await api('/transactions', {
        method: 'POST',
        body: {
          payment_method: paymentMethod,
          items: cart.map(toApiTransactionItem),
        },
      });
      setSavedId(transaction.code || transaction.id);
      setReceipt({
        code: transaction.code || transaction.id,
        occurredAt: transaction.occurred_at || new Date().toISOString(),
        staff: staffName,
        paymentMethod,
        status: 'Berhasil',
        items: cart.map((line) => ({
          name: line.name,
          qty: line.qty,
          modifiers: line.modifiers.map((modifier) => ({
            label: modifier.label,
            quantity: modifier.quantity,
          })),
          unitPrice: getLineUnitPrice(line),
          total: getLineUnitPrice(line) * line.qty,
        })),
        total: Number(transaction.total_amount),
      });
      setReceiptOpen(true);
      setAvailabilityLoading(true);
      setAvailabilityError('');
      refreshAvailability();
      setCart([]);
      setSelectedLineId(null);
      setSplittingLineId(null);
      setSplitQuantity(1);
    } catch (err) {
      setTransactionError(err.message);
      setAvailabilityLoading(true);
      setAvailabilityError('');
      refreshAvailability();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl p-4 pb-28 md:p-8">
      <PageHeader
        title={isAdmin ? 'Kasir admin' : 'Kasir'}
        subtitle={isAdmin ? 'Pilih menu, atur modifier per item, lalu simpan transaksi.' : `Shift ${staffName}. Pilih menu dan modifier untuk pesanan.`}
      />

      {isAdmin && (
        <section className="mb-6 rounded-2xl border-2 border-brand-maroon bg-white p-4 shadow-[2px_2px_0px_#3E1A2B]">
          {adminShiftLoading ? (
            <p className="text-sm text-gray-500">Memeriksa status shift admin...</p>
          ) : adminShiftError ? (
            <div role="alert" className="flex flex-col gap-2 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
              <p>{adminShiftError}</p>
              <button type="button" onClick={retryAdminShiftLoad} className="font-bold underline">Coba lagi</button>
            </div>
          ) : adminShift ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold text-brand-maroon">Shift admin aktif</p>
                <p className="text-sm text-gray-500">Transaksi akan tercatat atas nama akun admin.</p>
                {cart.length > 0 && <p className="mt-1 text-xs font-semibold text-amber-700">Selesaikan atau kosongkan pesanan sebelum mengakhiri shift.</p>}
              </div>
              <button
                type="button"
                disabled={adminShiftSaving || saving || cart.length > 0}
                onClick={endAdminShift}
                className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2 text-sm font-bold text-brand-maroon disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adminShiftSaving ? 'Memproses...' : 'Akhiri shift admin'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-bold text-brand-maroon">Shift admin belum dimulai</p>
                <p className="text-sm text-gray-500">Mulai shift untuk membuka kasir dan mencatat transaksi.</p>
              </div>
              <button
                type="button"
                disabled={adminShiftSaving}
                onClick={startAdminShift}
                className="rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adminShiftSaving ? 'Memulai...' : 'Mulai shift admin'}
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="min-w-0 lg:col-span-2">
          <div className="mb-4 flex flex-col gap-3 md:flex-row">
            <label className="flex flex-1 items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-3 py-2">
              <Search size={18} className="text-gray-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari menu..." className="w-full outline-none text-sm text-brand-maroon" />
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((item) => (
                <button key={item} type="button" onClick={() => setCategory(item)} className={`whitespace-nowrap rounded-full border-2 border-brand-maroon px-4 py-2 text-sm font-bold ${category === item ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>
                  {item}
                </button>
              ))}
            </div>
          </div>

          {loadingMenu && <p className="mb-4 text-sm text-gray-500">Memuat menu dan tambahan...</p>}
          {menuError && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p>{menuError}</p>
              <button type="button" onClick={retryMenuLoad} className="mt-2 font-bold underline">Coba lagi</button>
            </div>
          )}
          {availabilityLoading && <p className="mb-4 text-sm text-gray-500">Memuat ketersediaan stok...</p>}
          {availabilityError && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p>{availabilityError}</p>
              <button type="button" onClick={retryAvailabilityLoad} className="mt-2 font-bold underline">Coba lagi</button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {visibleItems.map((item) => {
              const quantity = cart.filter((line) => line.menuId === item.id).reduce((sum, line) => sum + line.qty, 0);
              const isSelected = selectedLine?.menuId === item.id;
              const stockTotal = menuStockTotal(item.id);
              const stockLeft = menuStockLeft(item.id);
              const noMore = stockLeft < 1;
              return (
                <article key={item.id} className={`relative flex flex-col rounded-2xl border-2 p-3 transition-all md:p-4 ${isSelected ? 'border-brand-orange bg-[#FFF6F4] shadow-[3px_3px_0px_#EE5836]' : 'border-brand-maroon bg-white shadow-[2px_2px_0px_#3E1A2B]'}`}>
                  {quantity > 0 && <span className="absolute -left-2 -top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-brand-maroon bg-brand-orange px-1 text-xs font-bold text-white">{quantity}</span>}
                  <button type="button" disabled={saving || !cashierReady || !availabilityReady || noMore} onClick={() => addMenuItem(item)} className="flex w-full flex-1 flex-col text-left disabled:opacity-60">
                    <span className="mb-3 flex h-20 w-full items-center justify-center rounded-xl border-2 border-brand-maroon bg-[#EBDCA4] md:h-24"><Coffee size={28} className="text-brand-maroon opacity-60" /></span>
                    <span className="flex-1 text-sm font-bold leading-tight text-brand-maroon">{item.name}</span>
                    <span className="my-2 font-mono text-xs text-gray-600">{money(item.price)}</span>
                    {stockTotal < 1 ? (
                      <span className="mb-2 w-fit rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">Stok habis</span>
                    ) : noMore ? (
                      <span className="mb-2 w-fit rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Sesuai batas stok</span>
                    ) : stockLeft <= 5 ? (
                      <span className="mb-2 w-fit rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Sisa {stockLeft}</span>
                    ) : null}
                  </button>
                  {quantity > 0 ? (
                    <div className="flex items-center justify-between overflow-hidden rounded-lg border-2 border-brand-maroon bg-white">
                      <button type="button" disabled={saving} aria-label={`Kurangi ${item.name}`} onClick={() => adjustProductQuantity(item, -1)} className="px-3 py-1.5 text-brand-maroon hover:bg-[#FCEAE8] disabled:opacity-50"><Minus size={16} /></button>
                      <span className="flex-1 border-x-2 border-brand-maroon py-1.5 text-center text-sm font-bold text-brand-maroon">{quantity}</span>
                      <button type="button" disabled={saving || !cashierReady || !availabilityReady || noMore} aria-label={`Tambah ${item.name}`} onClick={() => adjustProductQuantity(item, 1)} className="px-3 py-1.5 text-brand-maroon hover:bg-[#FCEAE8] disabled:opacity-50"><Plus size={16} /></button>
                    </div>
                  ) : (
                    <button type="button" disabled={saving || !cashierReady || !availabilityReady || noMore} onClick={() => addMenuItem(item)} className="flex w-full items-center justify-center gap-1 rounded-lg border-2 border-brand-maroon bg-brand-orange py-1.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Tambah</button>
                  )}
                </article>
              );
            })}
            {!visibleItems.length && !loadingMenu && !menuError && <p className="col-span-full rounded-2xl bg-white p-6 text-center text-sm text-gray-500">Menu tidak ditemukan.</p>}
          </div>
        </section>

        <aside id="cashier-order-panel" className="h-fit scroll-mt-6 rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6 lg:sticky lg:top-8">
          <div className="mb-4 flex items-center justify-between border-b-2 border-gray-100 pb-4">
            <div className="flex items-center gap-2 text-brand-maroon">
              <ShoppingCart size={20} />
              <h2 className="font-display text-lg font-bold">Pesanan baru</h2>
            </div>
            <span className="rounded-full bg-[#EBDCA4] px-3 py-1 text-xs font-bold text-brand-maroon">{itemCount} item</span>
          </div>

          <div className="mb-5 space-y-3 lg:max-h-72 lg:overflow-y-auto">
            {cart.length ? cart.map((line) => {
              const lineTotal = getLineUnitPrice(line) * line.qty;
              const lineModifiers = line.modifiers.map((modifier) => `${modifier.label}${modifier.quantity > 1 ? ` ×${modifier.quantity}` : ''}`).join(', ');
              return (
                <article key={line.lineId} className={`rounded-xl border p-3 ${selectedLineId === line.lineId ? 'border-brand-orange bg-[#FFF6F4]' : 'border-gray-200'}`}>
                  <button type="button" disabled={saving} onClick={() => setSelectedLineId(line.lineId)} className="mb-2 flex w-full items-start justify-between gap-2 text-left disabled:opacity-60">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-brand-maroon">{line.name}</span>
                      <span className="block text-xs text-gray-500">{lineModifiers || 'Tanpa modifier'} · {money(getLineUnitPrice(line))}/item</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs font-bold text-brand-maroon">{money(lineTotal)}</span>
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-gray-400">{selectedLineId === line.lineId ? 'Dipilih' : 'Pilih modifier'}</span>
                    <div className="flex items-center rounded-lg border border-brand-maroon">
                      <button type="button" disabled={saving} aria-label={`Kurangi ${line.name}`} onClick={() => updateQuantity(line.lineId, -1)} className="p-1.5 text-brand-maroon disabled:opacity-50"><Minus size={13} /></button>
                      <span className="border-x border-brand-maroon px-2 text-xs font-bold">{line.qty}</span>
                      <button type="button" disabled={saving || !cashierReady || !availabilityReady || !canAddToLine(line)} title={canAddToLine(line) ? undefined : 'Stok tidak cukup'} aria-label={`Tambah ${line.name}`} onClick={() => updateQuantity(line.lineId, 1)} className="p-1.5 text-brand-maroon disabled:opacity-50"><Plus size={13} /></button>
                    </div>
                  </div>
                  {line.modifiers.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {line.modifiers.map((modifier) => (
                        <span key={modifier.id} className="inline-flex items-center gap-1 rounded-full border border-brand-maroon bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-maroon">
                          {modifier.label}{modifier.quantity > 1 ? ` ×${modifier.quantity}` : ''}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => removeModifier(line.lineId, modifier.id)}
                            aria-label={`Hapus modifier ${modifier.label} dari ${line.name}`}
                            title={`Hapus ${modifier.label}`}
                            className="ml-1 rounded-full p-1 text-brand-maroon hover:bg-[#FCEAE8] disabled:opacity-50"
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {line.qty > 1 && (splittingLineId === line.lineId ? (
                    <div className="mt-3 rounded-xl border-2 border-brand-orange bg-white p-3">
                      <p className="mb-2 text-xs font-bold text-brand-maroon">Berapa item yang ingin dipisah?</p>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center rounded-xl border-2 border-brand-maroon">
                          <button
                            type="button"
                            aria-label="Kurangi jumlah item yang dipisah"
                            disabled={saving || splitQuantity <= 1}
                            onClick={() => setSplitQuantity((current) => Math.max(1, current - 1))}
                            className="min-h-11 min-w-11 text-brand-maroon disabled:opacity-40"
                          ><Minus size={16} className="mx-auto" /></button>
                          <span className="min-w-12 border-x-2 border-brand-maroon px-3 py-2 text-center font-bold text-brand-maroon">{splitQuantity}</span>
                          <button
                            type="button"
                            aria-label="Tambah jumlah item yang dipisah"
                            disabled={saving || splitQuantity >= line.qty - 1}
                            onClick={() => setSplitQuantity((current) => Math.min(line.qty - 1, current + 1))}
                            className="min-h-11 min-w-11 text-brand-maroon disabled:opacity-40"
                          ><Plus size={16} className="mx-auto" /></button>
                        </div>
                        <span className="text-right text-xs text-gray-500">Maks. {line.qty - 1} item</span>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => { setSplittingLineId(null); setSplitQuantity(1); }}
                          className="min-h-11 flex-1 rounded-lg border-2 border-brand-maroon bg-white px-3 text-sm font-bold text-brand-maroon disabled:opacity-50"
                        >Batal</button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => splitItems(line)}
                          className="min-h-11 flex-1 rounded-lg border-2 border-brand-maroon bg-brand-orange px-3 text-sm font-bold text-white disabled:opacity-50"
                        >Pisahkan {splitQuantity}</button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => beginSplit(line)}
                      className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-maroon bg-[#FDF8E8] px-3 text-sm font-bold text-brand-maroon hover:bg-[#F6EDCF] disabled:opacity-50"
                    >
                      <Split size={17} /> Pisahkan item
                    </button>
                  ))}
                </article>
              );
            }) : <p className="py-6 text-center text-sm text-gray-400">Klik kartu menu untuk menambahkannya.</p>}
          </div>

          {cartError && <p role="alert" className="mb-4 text-sm font-bold text-red-700">{cartError}</p>}
          {overStock.length > 0 && (
            <p role="alert" className="mb-4 text-sm font-bold text-red-700">
              Stok tidak cukup untuk: {overStock.join(', ')}. Kurangi pesanan sebelum menyimpan.
            </p>
          )}

          <div className="mb-5 rounded-xl bg-[#FDF8E8] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Modifier item</p>
              {selectedLine && <span className="max-w-[65%] truncate text-xs font-bold text-brand-maroon">{selectedLine.name} ×{selectedLine.qty}</span>}
            </div>
            <p className="mb-3 text-[11px] leading-relaxed text-gray-500">
              {selectedLine ? 'Modifier hanya untuk item terpilih dan berlaku ke semua qty di baris ini.' : 'Pilih item di pesanan untuk mengatur modifier.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {modifiers.map((modifier) => {
                const count = selectedLine ? getModifierCount(selectedLine, modifier.id) : 0;
                return (
                  <button
                    key={modifier.id}
                    type="button"
                    disabled={!selectedLine || saving || (isAdmin && !cashierReady) || (modifier.kind === 'addon' && !availabilityReady) || !canAddModifier(modifier, selectedLine)}
                    onClick={() => updateModifier(modifier)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${count ? 'border-brand-orange bg-brand-maroon text-white' : 'border-brand-maroon bg-white text-brand-maroon'}`}
                  >
                    {modifier.label}{modifier.price ? ` +${money(modifier.price)}` : ''}{count > 0 ? ` · ${count}` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Metode pembayaran</p>
          <div className="mb-5 flex overflow-hidden rounded-xl border-2 border-brand-maroon">
            {['QRIS', 'Tunai'].map((method) => (
              <button key={method} type="button" disabled={saving || (isAdmin && !cashierReady)} onClick={() => setPaymentMethod(method)} className={`flex flex-1 items-center justify-center gap-2 py-2 text-sm font-bold disabled:opacity-50 ${paymentMethod === method ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>
                {method === 'QRIS' ? <QrCode size={16} /> : <Banknote size={16} />}{method}
              </button>
            ))}
          </div>

          <div className="mb-5 flex items-end justify-between border-t-2 border-dashed border-gray-300 pt-4">
            <span className="font-bold text-brand-maroon">Total</span>
            <span className="font-mono text-2xl font-extrabold text-brand-maroon">{money(total)}</span>
          </div>
          <button type="button" disabled={!cart.length || saving || !cashierReady || !availabilityReady || overStock.length > 0} onClick={saveTransaction} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-maroon bg-brand-orange py-3 font-bold text-white shadow-[2px_2px_0px_#3E1A2B] disabled:opacity-50">
            <CheckCircle2 size={18} /> {saving ? 'Menyimpan...' : 'Simpan transaksi'}
          </button>
          {transactionError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-700">{transactionError}</p>}
          {savedId && (
            <div role="status" className="mt-3 text-center text-sm font-bold text-green-700">
              <p>Transaksi {savedId} berhasil disimpan.</p>
              <button type="button" onClick={() => setReceiptOpen(true)} className="mt-1 underline">Lihat / cetak nota</button>
            </div>
          )}
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-brand-maroon bg-brand-cream/95 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-4px_12px_rgba(62,26,43,0.12)] backdrop-blur md:hidden">
        <button
          type="button"
          onClick={() => document.getElementById('cashier-order-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="flex w-full items-center justify-between gap-3 rounded-xl border-2 border-brand-maroon bg-brand-orange px-4 py-3 text-left text-white shadow-[2px_2px_0px_#3E1A2B]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <ShoppingCart size={18} className="shrink-0" />
            <span className="truncate text-sm font-bold">{itemCount} item · Lihat pesanan</span>
          </span>
          <span className="shrink-0 font-mono text-sm font-extrabold">{money(total)}</span>
        </button>
      </div>

      {receipt && receiptOpen && (
        <TransactionReceipt receipt={receipt} onClose={() => setReceiptOpen(false)} />
      )}
    </div>
  );
}
