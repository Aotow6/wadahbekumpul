import React, { useMemo, useState } from 'react';
import { Ban, Search, Trash2 } from 'lucide-react';
import CancellationDialog from '../../components/CancellationDialog';
import DateNavigator from '../../components/DateNavigator';
import Modal from '../../components/Modal';
import PageHeader from '../../components/PageHeader';
import { formatDate, getTodayDate } from '../../utils/dates';
import { readTransactions, saveTransactions } from '../../utils/transactions';

const money = (value) => `Rp${value.toLocaleString('id-ID')}`;

export default function AdminRiwayat() {
  const [transactions, setTransactions] = useState(readTransactions);
  const [date, setDate] = useState(getTodayDate);
  const [filter, setFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const dateTransactions = transactions.filter((item) => item.date === date);
  const filteredTransactions = useMemo(() => dateTransactions.filter((item) => {
    const matchesStatus = filter === 'Semua' || item.status === filter;
    const query = search.trim().toLowerCase();
    const matchesSearch = `${item.id} ${item.staff} ${item.items} ${item.method} ${item.status} ${item.cancelReason || ''} ${item.cancelledBy || ''}`.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  }), [dateTransactions, filter, search]);
  const successfulTransactions = dateTransactions.filter((item) => item.status === 'Berhasil');
  const successfulTotal = successfulTransactions.reduce((sum, item) => sum + item.total, 0);

  const deleteTransaction = () => {
    if (!pendingAction) return;
    const updatedTransactions = transactions.filter((item) => item.id !== pendingAction.transaction.id);
    saveTransactions(updatedTransactions);
    setTransactions(updatedTransactions);
    setPendingAction(null);
  };

  const cancelTransaction = (reason) => {
    if (!pendingAction) return;
    const updatedTransactions = transactions.map((item) => item.id === pendingAction.transaction.id
      ? { ...item, status: 'Dibatalkan', cancelReason: reason, cancelledBy: 'Owner', cancelledAt: new Date().toISOString() }
      : item);
    saveTransactions(updatedTransactions);
    setTransactions(updatedTransactions);
    setPendingAction(null);
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Riwayat transaksi" subtitle="Cari transaksi berdasarkan tanggal, staff, menu, atau metode pembayaran." />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-brand-maroon bg-brand-orange p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide">Penjualan berhasil</p><p className="mt-1 font-display text-2xl font-extrabold">{money(successfulTotal)}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Transaksi berhasil</p><p className="mt-1 font-display text-2xl font-extrabold">{successfulTransactions.length}</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-5 text-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Dibatalkan</p><p className="mt-1 font-display text-2xl font-extrabold">{dateTransactions.filter((item) => item.status === 'Dibatalkan').length}</p>
        </div>
      </div>

      <section className="rounded-3xl border-2 border-brand-maroon bg-white p-4 shadow-[4px_4px_0px_#3E1A2B] md:p-6">
        <div className="mb-5 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-maroon">Transaksi · {formatDate(date)}</h2>
              <p className="mt-1 text-xs text-gray-500">{dateTransactions.length} transaksi pada tanggal ini</p>
            </div>
            <div className="w-full md:w-[360px]"><DateNavigator value={date} onChange={setDate} /></div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border-2 border-brand-maroon px-3 py-2 md:max-w-sm">
            <Search size={16} className="text-gray-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari ID, staff, menu..." className="w-full outline-none text-sm" />
          </label>
        </div>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {['Semua', 'Berhasil', 'Dibatalkan'].map((status) => (
            <button key={status} type="button" onClick={() => setFilter(status)} className={`whitespace-nowrap rounded-full border-2 border-brand-maroon px-4 py-1.5 text-xs font-bold ${filter === status ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon'}`}>{status}</button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left">
            <thead><tr className="border-b-2 border-gray-100 text-[10px] uppercase tracking-wider text-gray-500">
              <th className="p-3">ID / Waktu</th><th className="p-3">Menu</th><th className="p-3">Staff</th><th className="p-3">Pembayaran</th><th className="p-3 text-right">Total</th><th className="p-3 text-center">Status</th><th className="p-3 text-center">Aksi</th>
            </tr></thead>
            <tbody>{filteredTransactions.map((item) => (
              <tr key={item.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                <td className="p-3"><p className="text-sm font-bold text-brand-maroon">{item.id}</p><p className="font-mono text-xs text-gray-500">{item.time}</p></td>
                <td className="max-w-sm p-3 text-sm text-brand-maroon">{item.items}</td>
                <td className="p-3 text-sm font-bold text-brand-maroon">{item.staff}</td>
                <td className="p-3 text-xs font-bold text-brand-maroon">{item.method}</td>
                <td className="p-3 text-right font-mono text-sm text-brand-maroon">{money(item.total)}</td>
                <td className="p-3 text-center">
                  <span className={`whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-bold ${item.status === 'Berhasil' ? 'border-brand-maroon text-brand-maroon' : 'border-brand-orange bg-[#FCEAE8] text-brand-orange'}`}>{item.status}</span>
                  {item.cancelReason && <p title={item.cancelReason} className="mt-1 max-w-40 text-[10px] text-gray-500">{item.cancelledBy} · {item.cancelReason}</p>}
                  {item.cancelledAt && <p className="mt-1 text-[10px] text-gray-400">{new Date(item.cancelledAt).toLocaleString('id-ID')}</p>}
                </td>
                <td className="p-3">
                  <div className="flex justify-center gap-2">
                    <button type="button" disabled={item.status === 'Dibatalkan'} onClick={() => setPendingAction({ type: 'cancel', transaction: item })} aria-label={`Batalkan ${item.id}`} title="Batalkan transaksi" className="rounded-lg border border-brand-maroon p-2 text-brand-maroon hover:bg-[#FCEAE8] disabled:cursor-not-allowed disabled:opacity-40"><Ban size={15} /></button>
                    <button type="button" onClick={() => setPendingAction({ type: 'delete', transaction: item })} aria-label={`Hapus ${item.id}`} title="Hapus transaksi" className="rounded-lg border border-red-300 p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
          {!filteredTransactions.length && <p className="py-8 text-center text-sm text-gray-500">Tidak ada transaksi yang cocok dengan tanggal dan pencarian.</p>}
        </div>
      </section>

      {pendingAction?.type === 'cancel' && (
        <CancellationDialog
          transaction={pendingAction.transaction}
          cancelledBy="Owner"
          onClose={() => setPendingAction(null)}
          onConfirm={cancelTransaction}
        />
      )}

      {pendingAction?.type === 'delete' && (
        <Modal
          title="Hapus transaksi?"
          description={`${pendingAction.transaction.id} akan dihapus permanen dari riwayat.`}
          onClose={() => setPendingAction(null)}
        >
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setPendingAction(null)} className="rounded-xl border-2 border-brand-maroon bg-white px-4 py-2.5 text-sm font-bold text-brand-maroon">Kembali</button>
            <button type="button" onClick={deleteTransaction} className="rounded-xl border-2 border-brand-maroon bg-red-600 px-4 py-2.5 text-sm font-bold text-white">Hapus transaksi</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
