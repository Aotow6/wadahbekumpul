import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const CASH_CLOSINGS_KEY = 'wadah.cashClosings';
const SYSTEM_CASH = 1268000;
const SYSTEM_QRIS = 2540000;
const money = (value) => `Rp${Math.abs(value).toLocaleString('id-ID')}`;
const signedMoney = (value) => `${value >= 0 ? '+' : '-'}${money(value)}`;
const percentage = (difference, total) => `${((Math.abs(difference) / total) * 100).toFixed(1).replace('.', ',')}%`;

export default function AdminKasirAkhir() {
  const [cashCounted, setCashCounted] = useState(1284000);
  const [qrisCounted, setQrisCounted] = useState(2481000);
  const [saved, setSaved] = useState(false);
  const cashDifference = cashCounted - SYSTEM_CASH;
  const qrisDifference = qrisCounted - SYSTEM_QRIS;
  const systemTotal = SYSTEM_CASH + SYSTEM_QRIS;
  const countedTotal = cashCounted + qrisCounted;
  const totalDifference = countedTotal - systemTotal;
  const isQrisOverLimit = Math.abs(qrisDifference) / SYSTEM_QRIS > 0.02;

  const saveClosing = () => {
    const closings = JSON.parse(localStorage.getItem(CASH_CLOSINGS_KEY) || '[]');
    const now = new Date();
    const record = {
      id: `K-${Date.now()}`,
      date: now.toISOString(),
      systemCash: SYSTEM_CASH,
      countedCash: cashCounted,
      systemQris: SYSTEM_QRIS,
      countedQris: qrisCounted,
      systemTotal,
      countedTotal,
      difference: totalDifference,
    };
    localStorage.setItem(CASH_CLOSINGS_KEY, JSON.stringify([record, ...closings]));
    setSaved(true);
  };

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <PageHeader 
        title="Kas akhir hari" 
        subtitle="Hitung uang yang benar-benar kamu terima, lalu cocokkan dengan data sistem." 
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* KOLOM KIRI (Form Hitung Kas) */}
        <div className="lg:col-span-2">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-2xl font-bold text-brand-maroon font-display mb-1">Hitung kas hari ini</h2>
            <p className="text-sm text-gray-500 font-medium mb-6">Selisih di atas 2% dari data sistem akan ditandai.</p>

            {/* SECTION TUNAI */}
            <div className="border-2 border-brand-maroon rounded-2xl p-4 md:p-5 mb-5">
              <div className="flex flex-col md:flex-row justify-between md:items-center mb-4 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg border-2 border-brand-maroon flex items-center justify-center">
                    <span className="font-bold text-brand-maroon font-mono text-sm">Rp</span>
                  </div>
                  <h3 className="font-bold text-lg text-brand-maroon font-display">Tunai</h3>
                </div>
                <span className={`text-[9px] font-bold border px-3 py-1 rounded-full flex items-center gap-1 w-fit ${Math.abs(cashDifference) / SYSTEM_CASH > 0.02 ? 'text-brand-orange border-brand-orange bg-[#FCEAE8]' : 'text-brand-maroon border-brand-maroon'}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span> {Math.abs(cashDifference) / SYSTEM_CASH > 0.02 ? 'LEBIH DARI 2%' : 'AMAN'}
                </span>
              </div>

              {/* Grid Responsif: 1 kolom di HP, 3 kolom di Laptop */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Menurut sistem</p>
                  <p className="font-mono text-lg text-gray-600">{money(SYSTEM_CASH)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Yang kamu hitung</p>
                  <input 
                    type="number"
                    min="0"
                    value={cashCounted}
                    onChange={(event) => { setCashCounted(Number(event.target.value)); setSaved(false); }}
                    className="w-full border-2 border-brand-maroon rounded-lg px-3 py-2 font-mono text-sm text-brand-maroon focus:outline-none focus:ring-2 focus:ring-brand-orange"
                  />
                </div>
                <div className="text-left md:text-right mt-2 md:mt-0">
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Selisih</p>
                  <p className={`font-mono text-lg font-bold ${cashDifference >= 0 ? 'text-green-600' : 'text-brand-orange'}`}>{signedMoney(cashDifference)}</p>
                  <p className="text-[10px] text-gray-500">{percentage(cashDifference, SYSTEM_CASH)} dari sistem</p>
                </div>
              </div>
            </div>

            {/* SECTION QRIS */}
            <div className="border-2 border-brand-orange rounded-2xl p-4 md:p-5 mb-8 relative">
              <div className="flex flex-col md:flex-row justify-between md:items-center mb-4 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg border-2 border-brand-orange flex items-center justify-center">
                    <span className="font-bold text-brand-orange font-mono text-sm">QR</span>
                  </div>
                  <h3 className="font-bold text-lg text-brand-orange font-display">QRIS</h3>
                </div>
                <span className={`text-[9px] font-bold border px-3 py-1 rounded-full flex items-center gap-1 w-fit ${isQrisOverLimit ? 'text-brand-orange border-brand-orange bg-[#FCEAE8]' : 'text-brand-maroon border-brand-maroon'}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span> {isQrisOverLimit ? 'LEBIH DARI 2%' : 'AMAN'}
                </span>
              </div>

              {/* Grid Responsif */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mb-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Menurut sistem</p>
                  <p className="font-mono text-lg text-gray-600">{money(SYSTEM_QRIS)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Yang kamu hitung</p>
                  <input 
                    type="number"
                    min="0"
                    value={qrisCounted}
                    onChange={(event) => { setQrisCounted(Number(event.target.value)); setSaved(false); }}
                    className="w-full border-2 border-brand-orange rounded-lg px-3 py-2 font-mono text-sm text-brand-orange focus:outline-none focus:ring-2 focus:ring-brand-orange"
                  />
                </div>
                <div className="text-left md:text-right mt-2 md:mt-0">
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Selisih</p>
                  <p className={`font-mono text-lg font-bold ${qrisDifference >= 0 ? 'text-green-600' : 'text-brand-orange'}`}>{signedMoney(qrisDifference)}</p>
                  <p className="text-[10px] text-gray-500">{percentage(qrisDifference, SYSTEM_QRIS)} dari sistem</p>
                </div>
              </div>

              {/* Warning Box */}
              <div className="bg-[#FCEAE8] rounded-xl p-3 flex items-start gap-2">
                <AlertTriangle size={16} className="text-brand-orange flex-shrink-0 mt-0.5" />
                <p className="text-xs text-brand-maroon font-medium leading-relaxed">
                  Cek <strong>Riwayat Transaksi</strong> dulu. Ada 1 transaksi dibatalkan hari ini (T-0087) yang bisa jadi penyebabnya.
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* KOLOM KANAN (Rekap & Tombol) */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* Kartu Selisih Total (Maroon) */}
          <div className="bg-brand-maroon text-white rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-2 text-gray-300">SELISIH TOTAL</p>
            <h2 className="text-4xl font-extrabold font-display mb-2">{signedMoney(totalDifference)}</h2>
            <p className="text-xs font-medium text-gray-300 mb-5">{percentage(totalDifference, systemTotal)} dari data sistem.</p>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[9px] text-gray-300 mb-1">Data sistem</p>
                <p className="font-mono text-sm">{money(systemTotal)}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[9px] text-gray-300 mb-1">Kamu hitung</p>
                <p className="font-mono text-sm">{money(countedTotal)}</p>
              </div>
            </div>
          </div>

          {/* Kartu Sebelum Tutup */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sebelum tutup</h3>
            <div className="space-y-4 mb-2">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
                <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" /> Kas tunai sudah dihitung
              </div>
              <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
                <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" /> QRIS sudah dihitung
              </div>
              <div className="flex items-start gap-2 text-sm font-medium text-gray-600">
                <AlertTriangle size={16} className="text-brand-orange flex-shrink-0 mt-0.5" /> 
                <span>3 menu belum punya resep. Laba kotor bisa terlihat lebih besar.</span>
              </div>
            </div>
          </div>

          {/* Tombol Aksi */}
          <div>
            <button onClick={saveClosing} className="w-full bg-brand-orange text-white font-bold text-lg py-3.5 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 mb-3">
              Simpan kas hari ini
            </button>
            {saved && <p role="status" className="mb-3 text-center text-sm font-bold text-green-700">Rekap kas berhasil disimpan.</p>}
            <Link to="/admin/riwayat-kasir-akhir" className="w-full flex justify-center items-center gap-1 text-sm font-bold text-brand-maroon hover:underline mb-2">
              Lihat riwayat kas akhir <ArrowRight size={14} />
            </Link>
            <Link to="/admin/riwayat" className="w-full flex justify-center items-center gap-1 text-sm font-bold text-brand-maroon hover:underline">
              Lihat Riwayat Transaksi <ArrowRight size={14} />
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}