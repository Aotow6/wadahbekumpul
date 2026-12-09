import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Gamepad2, Search } from 'lucide-react';
import CancellationDialog from '../../components/CancellationDialog';
import DateNavigator from '../../components/DateNavigator';
import PageHeader from '../../components/PageHeader';
import { formatDate, getTodayDate } from '../../utils/dates';
import { api, getUser } from '../../utils/api';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;
const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });

export default function AdminRiwayatPlayBox() {
  const [date, setDate] = useState(getTodayDate);
  const [filter, setFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pendingCancel, setPendingCancel] = useState(null);
  const [cancelSaving, setCancelSaving] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const requestId = useRef(0);

  const loadRentals = useCallback(async (targetDate) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError('');
    try {
      const data = await api(`/playbox?date=${targetDate}`);
      if (currentRequest === requestId.current) setRentals(data);
    } catch (err) {
      if (currentRequest === requestId.current) {
        setRentals([]);
        setLoadError(err.message);
      }
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRentals(date);
  }, [date, loadRentals]);

  const dateRentals = useMemo(() => rentals.map((rental) => ({
    id: rental.id,
    code: rental.code,
    time: formatTime(rental.occurred_at),
    duration: rental.duration_hours,
    pricePerHour: rental.rate_per_hour,
    staff: rental.staff_name,
    method: rental.payment_method,
    total: rental.amount,
    status: rental.status === 'BATAL' ? 'Dibatalkan' : 'Selesai',
    reason: rental.cancel_reason,
  })), [rentals]);

  const filteredRentals = useMemo(() => dateRentals.filter((rental) => {
    const matchesStatus = filter === 'Semua' || rental.status === filter;
    const searchable = `${rental.code} ${rental.staff} ${rental.method} ${rental.status} ${rental.time} ${rental.duration} ${rental.total}`;
    return matchesStatus && searchable.toLowerCase().includes(search.trim().toLowerCase());
  }), [dateRentals, filter, search]);

  // Sesi yang dibatalkan tidak dihitung ke pendapatan maupun jam sewa
  const validRentals = dateRentals.filter((rental) => rental.status === 'Selesai');
  const cancelledCount = dateRentals.length - validRentals.length;
  const totalRevenue = validRentals.reduce((sum, rental) => sum + rental.total, 0);
  const totalDuration = validRentals.reduce((sum, rental) => sum + rental.duration, 0);

  const cancelRental = async (reason) => {
    if (!pendingCancel || cancelSaving) return;
    setCancelSaving(true);
    setCancelError('');
    try {
      await api(`/playbox/${pendingCancel.id}/cancel`, { method: 'POST', body: { reason } });
      setPendingCancel(null);
      await loadRentals(date);
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancelSaving(false);
    }
  };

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
          <p className="mt-1 font-display text-2xl font-extrabold">{validRentals.length}</p>
          {cancelledCount > 0 && <p className="mt-1 text-xs font-medium text-gray-500">{cancelledCount} dibatalkan</p>}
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
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kode, staff, metode..." className="w-full text-sm outline-none" />
          </label>
        </div>

        {loadError && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <p>{loadError}</p>
            <button type="button" onClick={() => loadRentals(date)} className="mt-2 font-bold underline">Coba lagi</button>
          </div>
        )}

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {['Semua', 'Selesai', 'Dibatalkan'].map((status) => (
            <button key={status} type="button" onClick={() => setFilter(status)} className={`whitespace-nowrap rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${filter === status ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{status}</button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead><tr className="border-b-2 border-gray-100 text-[10px] uppercase tracking-wider text-gray-500">
              <th className="p-3">Kode / Waktu</th><th className="p-3">Durasi</th><th className="p-3">Tarif / jam</th><th className="p-3">Staff</th><th className="p-3">Pembayaran</th><th className="p-3 text-right">Total</th><th className="p-3 text-center">Status</th><th className="p-3 text-center">Aksi</th>
            </tr></thead>
            <tbody>{filteredRentals.map((rental) => (
              <tr key={rental.id} className={`border-b border-gray-100 last:border-0 hover:bg-gray-50 ${rental.status === 'Dibatalkan' ? 'opacity-60' : ''}`}>
                <td className="p-3"><p className="text-sm font-bold text-brand-maroon">{rental.code}</p><p className="font-mono text-xs text-gray-500">{formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })} · {rental.time}</p></td>
                <td className="p-3 text-sm text-brand-maroon">{rental.duration} jam</td>
                <td className="p-3 font-mono text-sm text-brand-maroon">{money(rental.pricePerHour)}</td>
                <td className="p-3 text-sm font-bold text-brand-maroon">{rental.staff}</td>
                <td className="p-3 text-xs font-bold text-brand-maroon">{rental.method}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(rental.total)}</td>
                <td className="p-3 text-center">
                  <span title={rental.reason || undefined} className="whitespace-nowrap rounded-full border border-brand-maroon px-3 py-1 text-[10px] font-bold text-brand-maroon">{rental.status}</span>
                  {rental.reason && <p className="mt-1 max-w-[180px] truncate text-[10px] text-gray-500" title={rental.reason}>{rental.reason}</p>}
                </td>
                <td className="p-3 text-center">
                  <button
                    type="button"
                    disabled={rental.status === 'Dibatalkan'}
                    onClick={() => { setCancelError(''); setPendingCancel(rental); }}
                    aria-label={`Batalkan ${rental.code}`}
                    title="Batalkan sewa"
                    className="rounded-lg border border-brand-maroon p-2 text-brand-maroon hover:bg-[#FCEAE8] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ban size={15} />
                  </button>
                </td>
              </tr>
            ))}</tbody>
          </table>
          {loading && <p className="py-8 text-center text-sm text-gray-500">Memuat…</p>}
          {!loading && !filteredRentals.length && <p className="py-8 text-center text-sm text-gray-500">{dateRentals.length ? 'Tidak ada sesi yang cocok dengan filter dan pencarian.' : 'Belum ada sesi pada tanggal ini.'}</p>}
        </div>
      </section>

      {pendingCancel && (
        <CancellationDialog
          transaction={{
            id: pendingCancel.id,
            code: pendingCancel.code,
            time: pendingCancel.time,
            staff: pendingCancel.staff,
            items: `Sewa PlayBox ${pendingCancel.duration} jam · ${pendingCancel.method}`,
            total: pendingCancel.total,
          }}
          cancelledBy={getUser()?.name || 'Admin'}
          saving={cancelSaving}
          error={cancelError}
          onClose={() => setPendingCancel(null)}
          onConfirm={cancelRental}
        />
      )}
    </div>
  );
}
