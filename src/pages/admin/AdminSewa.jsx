import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { Banknote, CheckCircle2, Gamepad2, QrCode } from 'lucide-react';
import { createPlayboxRental, readPlayboxPrice, readPlayboxRentals, savePlayboxRentals } from '../../utils/playbox';
const money = (value) => `Rp${value.toLocaleString('id-ID')}`;

export default function AdminSewa() {
  const [duration, setDuration] = useState(2);
  const [payment, setPayment] = useState('Tunai');
  const [rentals, setRentals] = useState(readPlayboxRentals);
  const [pricePerHour] = useState(readPlayboxPrice);
  const [saved, setSaved] = useState(false);
  const [todayDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  });
  const todayRentals = rentals.filter((item) => item.date === todayDate);
  const totalHours = todayRentals.reduce((sum, item) => sum + item.duration, 0);
  const revenue = todayRentals.reduce((sum, item) => sum + (item.total || item.duration * (item.pricePerHour || pricePerHour)), 0);

  const addRental = (event) => {
    event.preventDefault();
    setRentals(createPlayboxRental({ duration, method: payment, staff: 'Owner', pricePerHour }));
    setSaved(true);
  };

  const finishRental = (id) => {
    const updatedRentals = rentals.map((item) => item.id === id ? { ...item, status: 'Selesai' } : item);
    savePlayboxRentals(updatedRentals);
    setRentals(updatedRentals);
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Sewa PlayBox" subtitle="Catat durasi sewa, metode pembayaran, dan pantau sesi aktif." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={addRental} className="lg:col-span-2 bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-xl bg-[#EBDCA4] border-2 border-brand-maroon text-brand-maroon"><Gamepad2 size={22} /></div>
            <div><h2 className="text-xl font-bold text-brand-maroon font-display">Sewa baru</h2><p className="text-xs text-gray-500">Tarif {money(pricePerHour)} per jam.</p></div>
          </div>
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Durasi sewa</p>
          <div className="grid grid-cols-4 gap-2 mb-6">
            {[1, 2, 3, 4].map((hours) => <button type="button" key={hours} onClick={() => setDuration(hours)} className={`py-3 rounded-xl border-2 border-brand-maroon font-bold ${duration === hours ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{hours} jam</button>)}
          </div>
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Atur durasi (jam)</label>
          <input type="number" min="1" max="12" value={duration} onChange={(event) => setDuration(Math.max(1, Number(event.target.value) || 1))} className="w-full md:w-40 border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-brand-maroon font-mono mb-6" />
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Metode pembayaran</p>
          <div className="flex border-2 border-brand-maroon rounded-xl overflow-hidden mb-6">
            {['QRIS', 'Tunai'].map((method) => <button type="button" key={method} onClick={() => setPayment(method)} className={`flex-1 py-3 flex items-center justify-center gap-2 text-sm font-bold ${payment === method ? 'bg-brand-maroon text-white' : 'text-brand-maroon'}`}>{method === 'QRIS' ? <QrCode size={17} /> : <Banknote size={17} />}{method}</button>)}
          </div>
          <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-2xl p-5 mb-6 flex justify-between items-center gap-3">
            <div><p className="text-xs font-bold text-gray-500 uppercase">Total sewa</p><p className="text-sm text-brand-maroon mt-1">{duration} jam × {money(pricePerHour)}</p></div>
            <p className="text-2xl md:text-3xl font-extrabold font-display text-brand-maroon">{money(duration * pricePerHour)}</p>
          </div>
          <button type="submit" className="w-full bg-brand-orange text-white font-bold py-3 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] flex justify-center items-center gap-2"><CheckCircle2 size={18} /> Simpan sewa</button>
          {saved && <p role="status" className="mt-3 text-center text-sm font-bold text-green-700">Sewa berhasil dicatat.</p>}
        </form>

        <aside className="space-y-6">
          <div className="bg-brand-maroon text-white rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-xs font-bold text-gray-300 uppercase tracking-wide">Pendapatan sewa hari ini</p><p className="text-3xl font-extrabold font-display mt-2">{money(revenue)}</p>            <p className="text-xs text-gray-300 mt-2">{totalHours} jam disewa · {todayRentals.length} sesi</p>
          </div>
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sesi terbaru</h3>
            <div className="space-y-4">{rentals.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3 last:border-0">
                <div><p className="text-sm font-bold text-brand-maroon">{item.id} · {item.duration} jam</p><p className="text-xs text-gray-500">{item.time} · {item.staff} · {item.method}</p></div>
                {item.status === 'Berjalan' ? <button onClick={() => finishRental(item.id)} className="text-[10px] font-bold text-brand-maroon border border-brand-maroon rounded-full px-2 py-1 whitespace-nowrap">Selesaikan</button> : <span className="text-[10px] font-bold text-gray-500">Selesai</span>}
              </div>
            ))}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
