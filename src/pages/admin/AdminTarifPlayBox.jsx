import React, { useCallback, useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import MoneyInput from '../../components/MoneyInput';
import { CheckCircle2, Gamepad2 } from 'lucide-react';
import { api } from '../../utils/api';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

export default function AdminTarifPlayBox() {
  const [currentRate, setCurrentRate] = useState(null);
  const [price, setPrice] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadRate = useCallback(async () => {
    setLoadError('');
    try {
      const data = await api('/settings/playbox-rate');
      setCurrentRate(data.rate_per_hour);
      setPrice((current) => (current === '' && data.rate_per_hour ? Number(data.rate_per_hour) : current));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadRate();
  }, [loadRate]);

  const savePrice = async (event) => {
    event.preventDefault();
    if (saving) return;
    const value = Number(price);
    setSaved(false);
    if (price === '' || !Number.isSafeInteger(value) || value <= 0) {
      setSaveError('Isi harga berupa angka bulat lebih dari 0.');
      return;
    }
    if (value > 1000000) {
      setSaveError('Harga maksimal Rp1.000.000 per jam.');
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const data = await api('/settings/playbox-rate', {
        method: 'PUT',
        body: { rate_per_hour: value },
      });
      setCurrentRate(data.rate_per_hour);
      setSaved(true);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <PageHeader title="Tarif PlayBox" subtitle="Atur harga sewa per jam. Perubahan berlaku untuk sewa baru." />

      {loadError && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{loadError}</p>
          <button type="button" onClick={loadRate} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      <form onSubmit={savePrice} className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 rounded-xl bg-[#EBDCA4] border-2 border-brand-maroon text-brand-maroon"><Gamepad2 size={22} /></div>
          <div>
            <h2 className="text-xl font-bold text-brand-maroon font-display">Harga sewa per jam</h2>
            <p className="text-sm text-gray-500">
              Tarif saat ini: {!loaded ? 'memuat…' : currentRate === null ? 'belum diatur' : `${money(currentRate)} per jam`}
            </p>
          </div>
        </div>
        <label htmlFor="playbox-price" className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Harga (rupiah)</label>
        <MoneyInput
          id="playbox-price"
          maxDigits={7}
          required
          value={price}
          onChange={(nextValue) => {
            setPrice(nextValue);
            setSaved(false);
            setSaveError('');
          }}
          className="w-full md:w-64 border-2 border-brand-maroon rounded-xl px-4 py-3 text-brand-maroon font-mono"
        />
        <p className="text-xs text-gray-500 mt-2">Contoh: Rp10.000 per jam. Sewa yang sudah tercatat tidak ikut berubah.</p>
        <button
          type="submit"
          disabled={saving || !loaded}
          className="w-full md:w-auto mt-6 bg-brand-orange text-white font-bold px-6 py-3 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] flex justify-center items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CheckCircle2 size={18} /> {saving ? 'Menyimpan…' : 'Simpan tarif'}
        </button>
        {saveError && <p role="alert" className="mt-3 text-sm font-bold text-red-600">{saveError}</p>}
        {saved && !saveError && <p role="status" className="mt-3 text-sm font-bold text-green-700">Tarif PlayBox berhasil disimpan.</p>}
      </form>
    </div>
  );
}