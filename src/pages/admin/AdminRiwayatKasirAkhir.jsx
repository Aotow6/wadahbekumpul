import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import DateNavigator from '../../components/DateNavigator';
import PageHeader from '../../components/PageHeader';
import { formatDate, getTodayDate } from '../../utils/dates';

const CASH_CLOSINGS_KEY = 'wadah.cashClosings';
const money = (value) => `${value < 0 ? '-' : ''}Rp${Math.abs(value).toLocaleString('id-ID')}`;

function getLocalDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function AdminRiwayatKasirAkhir() {
  const [closings] = useState(() => JSON.parse(localStorage.getItem(CASH_CLOSINGS_KEY) || '[]'));
  const [date, setDate] = useState(getTodayDate);
  const [search, setSearch] = useState('');
  const dateClosings = useMemo(() => closings.filter((closing) => getLocalDate(closing.date) === date), [closings, date]);
  const filteredClosings = useMemo(() => dateClosings.filter((closing) => {
    const closingDate = new Date(closing.date);
    const searchable = `${closing.id} ${closingDate.toLocaleDateString('id-ID')} ${closingDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} ${closing.difference} ${closing.systemCash} ${closing.countedCash} ${closing.systemQris} ${closing.countedQris}`;
    return searchable.toLowerCase().includes(search.trim().toLowerCase());
  }), [dateClosings, search]);
  const totalDifference = dateClosings.reduce((sum, closing) => sum + closing.difference, 0);
  const latestClosing = dateClosings[0];

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <PageHeader title="Riwayat kasir akhir" subtitle="Lihat kembali rekap penutupan kas berdasarkan tanggal." />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-brand-maroon bg-brand-orange p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide">Jumlah rekap</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{dateClosings.length}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Akumulasi selisih</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{money(totalDifference)}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Rekap terakhir</p>
          <p className="mt-2 text-sm font-bold">{latestClosing ? new Date(latestClosing.date).toLocaleString('id-ID') : 'Belum ada rekap'}</p>
        </div>
      </div>

      <section className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="mb-5 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-maroon">Rekap · {formatDate(date)}</h2>
              <p className="mt-1 text-xs text-gray-500">{dateClosings.length} rekap pada tanggal ini</p>
            </div>
            <div className="w-full md:w-[360px]"><DateNavigator value={date} onChange={setDate} /></div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border-2 border-brand-maroon px-3 py-2 md:max-w-sm">
            <Search size={16} className="text-gray-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari ID, tanggal, selisih..." className="w-full text-sm outline-none" />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead><tr className="border-b-2 border-gray-100 text-[10px] uppercase tracking-wider text-gray-500">
              <th className="p-3">Tanggal / Waktu</th><th className="p-3 text-right">Kas sistem</th><th className="p-3 text-right">Kas dihitung</th><th className="p-3 text-right">QRIS sistem</th><th className="p-3 text-right">QRIS dihitung</th><th className="p-3 text-right">Selisih total</th>
            </tr></thead>
            <tbody>{filteredClosings.map((closing) => (
              <tr key={closing.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td className="p-3 text-sm font-bold text-brand-maroon">{new Date(closing.date).toLocaleString('id-ID')}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(closing.systemCash)}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(closing.countedCash)}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(closing.systemQris)}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(closing.countedQris)}</td>
                <td className={`p-3 text-right font-mono text-sm font-bold ${closing.difference < 0 ? 'text-brand-orange' : 'text-green-700'}`}>{money(closing.difference)}</td>
              </tr>
            ))}</tbody>
          </table>
          {!filteredClosings.length && <p className="py-8 text-center text-sm text-gray-500">{dateClosings.length ? 'Tidak ada rekap yang cocok dengan pencarian.' : 'Belum ada riwayat pada tanggal ini.'}</p>}
        </div>
      </section>
    </div>
  );
}
