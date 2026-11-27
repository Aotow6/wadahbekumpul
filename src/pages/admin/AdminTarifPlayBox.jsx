import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { CheckCircle2, Gamepad2 } from 'lucide-react';
import { DEFAULT_PLAYBOX_PRICE, PLAYBOX_PRICE_KEY, readPlayboxPrice } from '../../utils/playbox';

const money = (value) => `Rp${value.toLocaleString('id-ID')}`;

export default function AdminTarifPlayBox() {
  const [price, setPrice] = useState(readPlayboxPrice);
  const [saved, setSaved] = useState(false);

  const savePrice = (event) => {
    event.preventDefault();
    if (!Number.isSafeInteger(price) || price <= 0) return;
    localStorage.setItem(PLAYBOX_PRICE_KEY, String(price));
    setSaved(true);
  };

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <PageHeader title="Tarif PlayBox" subtitle="Atur harga sewa per jam. Perubahan berlaku untuk sewa baru." />
      <form onSubmit={savePrice} className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-xl bg-[#EBDCA4] border-2 border-brand-maroon text-brand-maroon"><Gamepad2 size={22} /></div>
          <div>
            <h2 className="text-xl font-bold text-brand-maroon font-display">Harga sewa per jam</h2>
            <p className="text-sm text-gray-500">Tarif saat ini: {money(readPlayboxPrice())} per jam</p>
          </div>
        </div>
        <label htmlFor="playbox-price" className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Harga (rupiah)</label>
        <input
          id="playbox-price"
          type="number"
          min="1"
          step="1"
          required
          value={price}
          onChange={(event) => {
            setPrice(Number(event.target.value));
            setSaved(false);
          }}
          className="w-full md:w-64 border-2 border-brand-maroon rounded-xl px-4 py-3 text-brand-maroon font-mono"
        />
        <p className="text-xs text-gray-500 mt-2">Contoh: {money(DEFAULT_PLAYBOX_PRICE)} per jam.</p>
        <button type="submit" className="w-full md:w-auto mt-6 bg-brand-orange text-white font-bold px-6 py-3 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] flex justify-center items-center gap-2">
          <CheckCircle2 size={18} /> Simpan tarif
        </button>
        {saved && <p role="status" className="mt-3 text-sm font-bold text-green-700">Tarif PlayBox berhasil disimpan.</p>}
      </form>
    </div>
  );
}
