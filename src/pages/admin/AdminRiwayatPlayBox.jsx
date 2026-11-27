import React, { useMemo, useState } from 'react';
import { Gamepad2, Search } from 'lucide-react';
import DateNavigator from '../../components/DateNavigator';
import PageHeader from '../../components/PageHeader';
import { formatDate, getTodayDate } from '../../utils/dates';
import { readPlayboxRentals } from '../../utils/playbox';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

export default function AdminRiwayatPlayBox() {
  const [rentals] = useState(readPlayboxRentals);
  const [date, setDate] = useState(getTodayDate);
  const [filter, setFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const dateRentals = useMemo(() => rentals.filter((rental) => rental.date === date), [date, rentals]);
  const filteredRentals = useMemo(() => dateRentals.filter((rental) => {
    const matchesStatus = filter === 'Semua' || rental.status === filter;
    const searchable = `${rental.id} ${rental.staff} ${rental.method} ${rental.status} ${rental.date} ${rental.time} ${rental.duration} ${rental.total}`;
    return matchesStatus && searchable.toLowerCase().includes(search.trim().toLowerCase());
  }), [dateRentals, filter, search]);
  const totalRevenue = dateRentals.reduce((sum, rental) => sum + (rental.total || rental.duration * (rental.pricePerHour || 10000)), 0);
  const totalDuration = dateRentals.reduce((sum, rental) => sum + rental.duration, 0);

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <PageHeader title="Riwayat PlayBox" subtitle="Lihat sesi sewa, tarif, dan metode pembayaran berdasarkan tanggal." />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-brand-maroon bg-brand-orange p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide">Total pendapatan</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{money(totalRevenue)}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Jumlah sesi</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{dateRentals.length}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Total waktu sewa</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{totalDuration} jam</p>
        </div>
      </div>

      <section className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="mb-5 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="flex items-center gap-2">
              <Gamepad2 size={20} className="text-brand-maroon" />
              <div>
                <h2 className="font-display text-xl font-bold text-brand-maroon">Sesi · {formatDate(date)}</h2>
                <p className="mt-1 text-xs text-gray-500">{dateRentals.length} sesi pada tanggal ini</p>
              </div>
            </div>
            <div className="w-full md:w-[360px]"><DateNavigator value={date} onChange={setDate} /></div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border-2 border-brand-maroon px-3 py-2 md:max-w-sm">
            <Search size={16} className="text-gray-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari ID, staff, metode..." className="w-full text-sm outline-none" />
          </label>
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {['Semua', 'Berjalan', 'Selesai'].map((status) => (
            <button key={status} type="button" onClick={() => setFilter(status)} className={`whitespace-nowrap rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${filter === status ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{status}</button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead><tr className="border-b-2 border-gray-100 text-[10px] uppercase tracking-wider text-gray-500">
              <th className="p-3">ID / Waktu</th><th className="p-3">Durasi</th><th className="p-3">Tarif / jam</th><th className="p-3">Staff</th><th className="p-3">Pembayaran</th><th className="p-3 text-right">Total</th><th className="p-3 text-center">Status</th>
            </tr></thead>
            <tbody>{filteredRentals.map((rental) => (
              <tr key={rental.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td className="p-3"><p className="text-sm font-bold text-brand-maroon">{rental.id}</p><p className="font-mono text-xs text-gray-500">{rental.date || '-'} · {rental.time}</p></td>
                <td className="p-3 text-sm text-brand-maroon">{rental.duration} jam</td>
                <td className="p-3 font-mono text-sm text-brand-maroon">{money(rental.pricePerHour || 10000)}</td>
                <td className="p-3 text-sm font-bold text-brand-maroon">{rental.staff}</td>
                <td className="p-3 text-xs font-bold text-brand-maroon">{rental.method}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(rental.total || rental.duration * (rental.pricePerHour || 10000))}</td>
                <td className="p-3 text-center"><span className="whitespace-nowrap rounded-full border border-brand-maroon px-3 py-1 text-[10px] font-bold text-brand-maroon">{rental.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
          {!filteredRentals.length && <p className="py-8 text-center text-sm text-gray-500">{dateRentals.length ? 'Tidak ada sesi yang cocok dengan tanggal dan pencarian.' : 'Belum ada sesi pada tanggal ini.'}</p>}
        </div>
      </section>
    </div>
  );
}
