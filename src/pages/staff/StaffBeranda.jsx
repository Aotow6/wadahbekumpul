import React from 'react';
import PageHeader from '../../components/PageHeader';
import { Receipt, Gamepad2, Wallet, Lock, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom'; // <-- Import Link dari react-router-dom

export default function StaffBeranda() {
  // Data dummy untuk transaksi terakhir
  const transactions = [
    { time: '14.28', items: '2× Kopi Susu Gula Aren, 1× Roti Bakar', method: 'QRIS', total: 'Rp62.000' },
    { time: '14.11', items: '1× Matcha Latte', method: 'TUNAI', total: 'Rp24.000' },
    { time: '13.47', items: '1× Americano, 1× Kentang Goreng', method: 'QRIS', total: 'Rp32.000' },
    { time: '13.20', items: '3× Teh Lemon', method: 'TUNAI', total: 'Rp42.000' },
  ];

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <PageHeader 
        title="Beranda" 
        subtitle="Halo, Rani. Semangat jaga kasirnya." 
      />

      {/* 3 KARTU STATISTIK ATAS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-brand-orange text-brand-maroon rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1">Penjualan Hari Ini</p>
          <h2 className="text-4xl font-extrabold font-display mb-1">Rp1.284.000</h2>
          <p className="text-xs opacity-80 font-medium">Diperbarui 16:32</p>
        </div>

        <div className="bg-white text-brand-maroon rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1 text-gray-500">Cup Terjual</p>
          <h2 className="text-4xl font-extrabold font-display mb-1">86</h2>
          <p className="text-xs font-medium text-gray-500">Dari 41 transaksi</p>
        </div>

        <div className="bg-brand-maroon text-white rounded-3xl p-6 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-xs tracking-wider uppercase mb-1 text-gray-300">Shift Kamu</p>
          <h2 className="text-2xl font-extrabold font-display mb-1 mt-2">Pagi, 09.00–16.00</h2>
          <p className="text-xs font-medium text-gray-300 mt-2">Sisa 1 jam 28 menit lagi</p>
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
            <p className="text-xs text-gray-500">Rp10.000 per jam</p>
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
          
          {/* INI BAGIAN YANG DIUBAH JADI LINK */}
          <Link to="/staff/riwayat" className="text-sm font-bold text-brand-maroon flex items-center gap-1 hover:underline">
            Lihat semua <ArrowRight size={16} />
          </Link>
        </div>

        <div className="flex flex-col gap-2">
          {transactions.map((trx, index) => (
            <div key={index} className="flex flex-col md:flex-row md:items-center justify-between py-3 border-b border-gray-100 last:border-0 hover:bg-gray-50 rounded-lg px-2 transition-colors">
              
              <div className="flex items-start md:items-center gap-4 flex-1">
                <span className="font-mono text-sm text-gray-500 w-12 pt-1 md:pt-0">{trx.time}</span>
                <p className="text-sm font-medium text-brand-maroon flex-1">{trx.items}</p>
              </div>

              <div className="flex items-center gap-4 mt-2 md:mt-0 ml-16 md:ml-0">
                <span className={`text-[10px] font-bold px-3 py-1 rounded-full border ${
                  trx.method === 'QRIS' 
                    ? 'bg-brand-maroon text-white border-brand-maroon' 
                    : 'bg-transparent text-brand-maroon border-brand-maroon'
                }`}>
                  {trx.method}
                </span>
                <span className="font-mono font-medium text-brand-maroon w-20 text-right">
                  {trx.total}
                </span>
              </div>
            </div>
          ))}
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