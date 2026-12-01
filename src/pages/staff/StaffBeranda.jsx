import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { Receipt, Gamepad2, Wallet, Lock, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, getUser } from '../../utils/api';

const money = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

const formatTime = (value) => new Date(value).toLocaleTimeString('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Makassar',
});

export default function StaffBeranda() {
  const staffName = getUser()?.name || sessionStorage.getItem('wadah.staffName') || 'Staff';
  const [transactions, setTransactions] = useState([]);
  const [currentShift, setCurrentShift] = useState(null);
  const [playboxRate, setPlayboxRate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      api('/transactions'),
      api('/shifts/current'),
      api('/settings/playbox-rate'),
    ])
      .then(([rows, shift, rate]) => {
        if (!active) return;
        setTransactions(rows);
        setCurrentShift(shift);
        setPlayboxRate(rate.rate_per_hour);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const retryLoad = () => {
    setLoading(true);
    setError('');
    setRefreshKey((current) => current + 1);
  };
  const successfulTransactions = transactions.filter((transaction) => transaction.status === 'SELESAI');
  const sales = successfulTransactions.reduce((sum, transaction) => sum + Number(transaction.total_amount), 0);
  const cups = successfulTransactions.reduce((sum, transaction) => sum + Number(transaction.cups), 0);
  const recentTransactions = transactions.slice(0, 4);
  const displayValue = (value) => (loading ? 'Memuat...' : error ? '—' : value);

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <PageHeader 
        title="Beranda" 
        subtitle={`Halo, ${staffName}. Semangat jaga kasirnya.`}
      />

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{error}</p>
          <button type="button" onClick={retryLoad} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      {/* 3 KARTU STATISTIK ATAS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-brand-orange text-brand-maroon rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1">Penjualanmu Hari Ini</p>
          <h2 className="text-4xl font-extrabold font-display mb-1">{displayValue(money(sales))}</h2>
          <p className="text-xs opacity-80 font-medium">{displayValue(`Dari ${successfulTransactions.length} transaksi berhasil`)}</p>
        </div>

        <div className="bg-white text-brand-maroon rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1 text-gray-500">Cup Terjual</p>
          <h2 className="text-4xl font-extrabold font-display mb-1">{displayValue(cups.toLocaleString('id-ID'))}</h2>
          <p className="text-xs font-medium text-gray-500">{displayValue(`${successfulTransactions.length} transaksi berhasil`)}</p>
        </div>

        <div className="bg-brand-maroon text-white rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1 text-gray-300">Shift Kamu</p>
          <h2 className="text-2xl font-extrabold font-display mb-1 mt-2">
            {loading ? 'Memuat...' : error ? '—' : currentShift ? currentShift.shift_label || 'Shift aktif' : 'Tidak ada shift aktif'}
          </h2>
          <p className="text-xs font-medium text-gray-300 mt-2">
            {loading ? 'Memuat status shift...' : error ? 'Status shift tidak tersedia.' : currentShift ? `Dimulai ${formatTime(currentShift.started_at)} WITA` : 'Shift belum berjalan.'}
          </p>
        </div>
      </div>

      {/* 3 TOMBOL AKSI CEPAT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Link to="/staff/kasir" className="bg-white rounded-2xl p-5 border-2 border-brand-maroon flex items-center gap-4 hover:bg-gray-50 transition-colors shadow-[2px_2px_0px_#3E1A2B]">
          <div className="bg-brand-orange text-white p-3 rounded-xl border-2 border-brand-maroon">
            <Receipt size={24} />
          </div>
          <div>
            <h3 className="font-bold text-brand-maroon">Buka Kasir</h3>
            <p className="text-xs text-gray-500">Catat pesanan baru</p>
          </div>
        </Link>

        <Link to="/staff/sewa" className="bg-white rounded-2xl p-5 border-2 border-brand-maroon flex items-center gap-4 hover:bg-gray-50 transition-colors shadow-[2px_2px_0px_#3E1A2B]">
          <div className="bg-[#EBDCA4] text-brand-maroon p-3 rounded-xl border-2 border-brand-maroon">
            <Gamepad2 size={24} />
          </div>
          <div>
            <h3 className="font-bold text-brand-maroon">Sewa PlayBox</h3>
            <p className="text-xs text-gray-500">{playboxRate === null ? (loading ? 'Memuat tarif...' : 'Tarif tidak tersedia') : `${money(playboxRate)} per jam`}</p>
          </div>
        </Link>

        <Link to="/staff/pengeluaran" className="bg-white rounded-2xl p-5 border-2 border-brand-maroon flex items-center gap-4 hover:bg-gray-50 transition-colors shadow-[2px_2px_0px_#3E1A2B]">
          <div className="bg-[#EBDCA4] text-brand-maroon p-3 rounded-xl border-2 border-brand-maroon">
            <Wallet size={24} />
          </div>
          <div>
            <h3 className="font-bold text-brand-maroon">Catat Pengeluaran</h3>
            <p className="text-xs text-gray-500">Belanja, listrik, dll.</p>
          </div>
        </Link>
      </div>

      {/* DAFTAR TRANSAKSI TERAKHIR */}
      <div className="bg-white rounded-3xl border-2 border-brand-maroon p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B] mb-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-xl font-bold text-brand-maroon font-display">Transaksi terakhirmu</h3>
          
          <Link to="/staff/riwayat" className="text-sm font-bold text-brand-maroon flex items-center gap-1 hover:underline">
            Lihat semua <ArrowRight size={16} />
          </Link>
        </div>

        <div className="flex flex-col gap-2">
          {recentTransactions.map((trx) => (
            <div key={trx.id} className="flex flex-col md:flex-row md:items-center justify-between py-3 border-b border-gray-100 last:border-0 hover:bg-gray-50 rounded-lg px-2 transition-colors">
              
              <div className="flex items-start md:items-center gap-4 flex-1">
                <span className="font-mono text-sm text-gray-500 w-12 pt-1 md:pt-0">{formatTime(trx.occurred_at)}</span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-brand-maroon">{trx.items_summary || 'Tidak ada rincian menu'}</p>
                  {trx.status === 'BATAL' && <p className="mt-1 text-xs font-bold text-brand-orange">Dibatalkan</p>}
                </div>
              </div>

              <div className="flex items-center gap-4 mt-2 md:mt-0 ml-16 md:ml-0">
                <span className={`text-[10px] font-bold px-3 py-1 rounded-full border ${
                  trx.payment_method === 'QRIS'
                    ? 'bg-brand-maroon text-white border-brand-maroon' 
                    : 'bg-transparent text-brand-maroon border-brand-maroon'
                }`}>
                  {trx.payment_method}
                </span>
                <span className="font-mono font-medium text-brand-maroon w-24 text-right">
                  {money(trx.total_amount)}
                </span>
              </div>
            </div>
          ))}
          {loading && <p className="py-6 text-center text-sm text-gray-500">Memuat transaksi...</p>}
          {!loading && !error && !recentTransactions.length && <p className="py-6 text-center text-sm text-gray-500">Belum ada transaksi hari ini.</p>}
        </div>
      </div>

      {/* FOOTER INFO (HPP DISEMBUNYIKAN) */}
      <div className="flex items-center gap-3 bg-[#EBDCA4] border-2 border-brand-maroon text-brand-maroon p-4 rounded-2xl w-full">
        <Lock size={18} />
        <p className="text-sm font-medium">HPP, margin, dan laba cuma keliatan di akun Admin.</p>
      </div>

    </div>
  );
}