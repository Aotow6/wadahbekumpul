import React, { useCallback, useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { Minus, Plus, QrCode, Banknote, CheckCircle2 } from 'lucide-react';
import { api } from '../../utils/api';

const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });

export default function StaffSewa() {
  const [duration, setDuration] = useState(2);
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [rate, setRate] = useState(null);
  const [rentalRows, setRentalRows] = useState([]);
  const [todaySummary, setTodaySummary] = useState({ playbox: 0, playbox_hours: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadData = useCallback(async () => {
    setLoadError('');
    try {
      const [rateData, rows, summary] = await Promise.all([
        api('/settings/playbox-rate'),
        api('/playbox'),
        api('/dashboard/today'),
      ]);
      setRate(rateData.rate_per_hour);
      setRentalRows(rows);
      setTodaySummary(summary);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pricePerHour = rate ?? 0;
  const totalPrice = duration * pricePerHour;
  // Total dan jam hari ini = seluruh kedai (dari dashboard). Daftar di bawahnya = sewa yang dicatat akun ini.
  const todayRevenue = todaySummary.playbox;
  const todayHours = todaySummary.playbox_hours;
  const todayRentals = rentalRows.map((row) => ({
    id: row.id,
    time: formatTime(row.occurred_at),
    duration: row.duration_hours,
    method: row.payment_method,
    total: row.amount,
    staff: row.staff_name,
    status: row.status,
  }));

  const saveRental = async () => {
    if (saving) return;
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      await api('/playbox', {
        method: 'POST',
        body: { duration_hours: duration, payment_method: paymentMethod },
      });
      setSaved(true);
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
        title="Sewa PlayBox" 
        subtitle={rate === null ? 'Memuat tarif…' : `Rp${pricePerHour.toLocaleString('id-ID')} per jam. Dicatat sebagai pendapatan terpisah dari menu.`}
      />

      {loadError && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{loadError}</p>
          <button type="button" onClick={loadData} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        
        {/* KOLOM KIRI (Form Sewa) - Tambah min-w-0 */}
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-4 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl md:text-2xl font-bold text-brand-maroon font-display mb-6">Sewa baru</h2>
            
            {/* Input Durasi */}
            <div className="mb-6">
              <p className="text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Durasi</p>
              <div className="flex items-center justify-between bg-[#FDF8E8] border-2 border-brand-maroon rounded-2xl p-3 md:p-4">
                <button 
                  onClick={() => setDuration(Math.max(1, duration - 1))}
                  className="w-10 h-10 md:w-12 md:h-12 flex items-center justify-center bg-white border-2 border-brand-maroon rounded-full hover:bg-gray-50 text-brand-maroon shadow-[2px_2px_0px_#3E1A2B] shrink-0"
                >
                  <Minus size={18} className="md:w-5 md:h-5" />
                </button>
                <div className="flex items-baseline gap-1 md:gap-2">
                  <span className="text-4xl md:text-5xl font-extrabold font-display text-brand-maroon">{duration}</span>
                  <span className="text-lg md:text-xl font-bold text-brand-maroon">jam</span>
                </div>
                <button 
                  onClick={() => setDuration(Math.min(24, duration + 1))}
                  className="w-10 h-10 md:w-12 md:h-12 flex items-center justify-center bg-brand-orange border-2 border-brand-maroon rounded-full hover:bg-opacity-90 text-white shadow-[2px_2px_0px_#3E1A2B] shrink-0"
                >
                  <Plus size={18} className="md:w-5 md:h-5" />
                </button>
              </div>
            </div>

            {/* Pilihan Cepat Durasi */}
            <div className="grid grid-cols-4 gap-2 mb-8">
              {[1, 2, 3, 4].map((jam) => (
                <button
                  key={jam}
                  onClick={() => setDuration(jam)}
                  className={`py-2 rounded-xl text-xs md:text-sm font-bold border-2 border-brand-maroon transition-colors ${
                    duration === jam ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                  }`}
                >
                  {jam} jam
                </button>
              ))}
            </div>

            {/* Metode Bayar */}
            <div className="mb-8">
              <p className="text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Metode bayar</p>
              <div className="flex border-2 border-brand-maroon rounded-xl overflow-hidden">
                <button 
                  onClick={() => setPaymentMethod('QRIS')}
                  className={`flex-1 py-2.5 md:py-3 flex items-center justify-center gap-2 text-xs md:text-sm font-bold border-r-2 border-brand-maroon transition-colors ${
                    paymentMethod === 'QRIS' ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                  }`}
                >
                  <QrCode size={16}/> QRIS
                </button>
                <button 
                  onClick={() => setPaymentMethod('Tunai')}
                  className={`flex-1 py-2.5 md:py-3 flex items-center justify-center gap-2 text-xs md:text-sm font-bold transition-colors ${
                    paymentMethod === 'Tunai' ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                  }`}
                >
                  <Banknote size={16}/> Tunai
                </button>
              </div>
            </div>

            {/* Total Otomatis (FIX: Layout Desktop) */}
            <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-2xl p-4 md:p-6 mb-8 flex flex-col md:flex-row md:justify-between md:items-center gap-2 md:gap-4">
              <div className="shrink-0">
                <p className="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Total otomatis</p>
                <p className="text-xs md:text-sm font-medium text-brand-maroon">{duration} jam × Rp{pricePerHour.toLocaleString('id-ID')}</p>
              </div>
              <p className="text-3xl md:text-4xl font-extrabold font-display text-brand-maroon text-left md:text-right mt-1 md:mt-0 break-all">
                Rp{totalPrice.toLocaleString('id-ID')}
              </p>
            </div>

            {/* Tombol Simpan */}
            <button
              onClick={saveRental}
              disabled={saving || rate === null}
              className="w-full bg-brand-orange text-white font-bold text-base md:text-lg py-3 md:py-4 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 size={20} /> {saving ? 'Menyimpan…' : 'Simpan sewa'}
            </button>
            {saveError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-600">{saveError}</p>}
            {saved && !saveError && <p role="status" className="mt-3 text-center text-sm font-bold text-green-700">Sewa berhasil dicatat.</p>}
          </div>
        </div>

        {/* KOLOM KANAN (Statistik & Riwayat) - Tambah min-w-0 */}
        <div className="lg:col-span-1 min-w-0 space-y-6">
          
          <div className="bg-brand-maroon text-white rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="font-bold text-[10px] md:text-xs tracking-wider uppercase mb-2 text-gray-300">Playbox hari ini</p>
            <h2 className="text-3xl md:text-4xl font-extrabold font-display mb-1">Rp{todayRevenue.toLocaleString('id-ID')}</h2>
            <p className="text-[10px] md:text-xs font-medium text-gray-300">{todayHours} jam disewa hari ini</p>
          </div>

          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sewa yang kamu catat hari ini</h3>
            
            <div className="flex flex-col gap-3">
              {todayRentals.slice(0, 5).map((item) => (
                <div key={item.id} className={`flex items-center justify-between border-b border-gray-100 pb-3 last:border-0 last:pb-0 ${item.status === 'BATAL' ? 'opacity-50 line-through' : ''}`}>
                  <div className="flex items-center gap-2 md:gap-3 shrink-0">
                    <span className="font-mono text-[10px] md:text-xs text-gray-500 w-8 md:w-10">{item.time}</span>
                    <span className="text-xs md:text-sm font-bold text-brand-maroon w-10 md:w-12">{item.duration} jam</span>
                  </div>
                  
                  <div className="flex items-center gap-2 md:gap-3 flex-1 justify-end min-w-0">
                    <span className={`text-[8px] md:text-[10px] font-bold px-2 py-1 rounded-full border shrink-0 ${
                      item.method === 'QRIS'
                        ? 'bg-brand-maroon text-white border-brand-maroon' 
                        : 'bg-transparent text-brand-maroon border-brand-maroon'
                    }`}>
                      {item.method.toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] md:text-xs font-medium text-brand-maroon text-right truncate">
                      Rp{(item.total || item.duration * (item.pricePerHour || pricePerHour)).toLocaleString('id-ID')}
                    </span>
                    <div className="w-6 h-6 rounded-full border border-brand-maroon flex items-center justify-center text-[9px] font-bold text-brand-maroon ml-1 md:ml-2 shrink-0">
                      {item.staff?.charAt(0) || '?'}
                    </div>
                  </div>
                </div>
              ))}
              {loading && <p className="text-sm text-gray-500 text-center py-4">Memuat…</p>}
              {!loading && !todayRentals.length && <p className="text-sm text-gray-500 text-center py-4">Belum ada sewa hari ini.</p>}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
} 