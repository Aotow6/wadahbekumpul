import React from 'react';
import PageHeader from '../../components/PageHeader';
import { AlertTriangle, ArrowUpRight, ArrowRight } from 'lucide-react';

export default function AdminBeranda() {
  // Data dummy untuk grafik batang
  const chartData = [
    { hour: '09', val: 96, height: 'h-[30%]' },
    { hour: '10', val: 158, height: 'h-[45%]' },
    { hour: '11', val: 224, height: 'h-[60%]' },
    { hour: '12', val: 348, height: 'h-[85%]', active: true },
    { hour: '13', val: 290, height: 'h-[75%]' },
    { hour: '14', val: 168, height: 'h-[50%]' },
    { hour: '15', val: 0, height: 'h-[5%]' },
    { hour: '16', val: 0, height: 'h-[5%]' },
    { hour: '17', val: 0, height: 'h-[5%]' },
    { hour: '18', val: 0, height: 'h-[5%]' },
    { hour: '19', val: 0, height: 'h-[5%]' },
    { hour: '20', val: 0, height: 'h-[5%]' },
    { hour: '21', val: 0, height: 'h-[5%]' },
  ];

  // Data dummy pemakaian bahan
  const bahanData = [
    { name: 'Biji kopi arabika', amount: '1.240 g', width: 'w-[85%]' },
    { name: 'Susu UHT', amount: '8,4 L', width: 'w-[70%]' },
    { name: 'Gula aren cair', amount: '1,6 L', width: 'w-[60%]' },
    { name: 'Es batu', amount: '6,8 kg', width: 'w-[80%]' },
    { name: 'Bubuk matcha', amount: '100 g', width: 'w-[40%]' },
    { name: 'Cup 12 oz', amount: '86 pcs', width: 'w-[90%]' },
  ];

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader 
        title="Beranda" 
        subtitle="Ringkasan penjualan, modal, dan laba." 
      />

      {/* 4 KARTU KPI ATAS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Penjualan */}
        <div className="bg-brand-orange text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1">Penjualan</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp1.284.500</h2>
          <p className="text-[10px] opacity-80 font-bold">41 transaksi hari ini</p>
        </div>

        {/* HPP */}
        <div className="bg-white text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">HPP</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp412.500</h2>
          <p className="text-[10px] font-bold text-gray-500">Dari resep menu terjual</p>
        </div>

        {/* Laba Kotor */}
        <div className="bg-brand-maroon text-white rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-300">Laba Kotor</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp871.500</h2>
          <p className="text-[10px] font-bold text-brand-orange">Margin 67,9%</p>
        </div>

        {/* Jumlah Cup */}
        <div className="bg-white text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">Jumlah Cup</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">86</h2>
          <p className="text-[10px] font-bold text-gray-500">Rata-rata 2,1 cup per transaksi</p>
        </div>
      </div>

      {/* BARIS TENGAH: GRAFIK & WARNING */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        
        {/* Grafik Penjualan */}
        <div className="lg:col-span-2 bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-brand-maroon font-display">Penjualan per jam</h3>
              <p className="text-xs text-gray-500 font-medium">Jam 12.00 paling ramai hari ini.</p>
            </div>
            <span className="text-[9px] font-bold text-brand-maroon bg-[#FDF8E8] border border-brand-maroon px-2 py-1 rounded-full">
              DALAM RIBU RUPIAH
            </span>
          </div>

          <div className="h-48 flex items-end justify-between gap-1 mt-8">
            {chartData.map((item, i) => (
              <div key={i} className="flex flex-col items-center flex-1 group">
                {/* Angka di atas bar */}
                <span className="text-[10px] font-bold text-brand-maroon mb-1 opacity-100 group-hover:opacity-100 transition-opacity">
                  {item.val > 0 ? item.val : ''}
                </span>
                {/* Bar */}
                <div 
                  className={`w-full max-w-[24px] rounded-t-sm border-2 border-brand-maroon ${item.height} ${
                    item.active ? 'bg-brand-orange' : item.val > 0 ? 'bg-brand-maroon' : 'bg-[#EBDCA4]'
                  }`}
                ></div>
                {/* Label Jam */}
                <span className={`text-[10px] font-bold mt-2 ${item.active ? 'text-brand-orange' : 'text-gray-400'}`}>
                  {item.hour}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Data Tidak Lengkap */}
        <div className="lg:col-span-1 bg-brand-orange border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B] text-brand-maroon">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={20} />
            <h3 className="text-lg font-bold font-display">Data Tidak Lengkap</h3>
          </div>
          <p className="text-xs font-medium mb-4 leading-relaxed">
            3 menu belum punya resep, jadi HPP-nya belum terhitung. Laba kotor bisa terlihat lebih besar dari aslinya.
          </p>

          <div className="space-y-2 mb-4">
            {['Roti Bakar Cokelat', 'Kentang Goreng', 'Pisang Goreng Keju'].map((item, i) => (
              <div key={i} className="flex items-center justify-between bg-white border-2 border-brand-maroon rounded-xl p-2 px-3">
                <span className="text-xs font-bold">{item}</span>
                <span className="text-[9px] font-bold border border-brand-maroon px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> BELUM LENGKAP
                </span>
              </div>
            ))}
          </div>

          <button className="w-full bg-brand-orange text-brand-maroon font-bold text-sm py-2 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2">
            <ArrowUpRight size={16} /> Lengkapi resep
          </button>
        </div>
      </div>

      {/* BARIS BAWAH: PEMAKAIAN BAHAN & LABA RUGI */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Pemakaian Bahan */}
        <div className="lg:col-span-2 bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-brand-maroon font-display">Pemakaian bahan</h3>
              <p className="text-xs text-gray-500 font-medium">Dihitung dari resep × menu terjual, bukan stok fisik.</p>
            </div>
            <span className="text-[9px] font-bold text-brand-maroon bg-[#EBDCA4] border border-brand-maroon px-2 py-1 rounded-full">
              TEORETIS
            </span>
          </div>

          <div className="space-y-4">
            {bahanData.map((bahan, i) => (
              <div key={i} className="flex items-center gap-4">
                <span className="text-sm font-bold text-brand-maroon w-36">{bahan.name}</span>
                <div className="flex-1 h-3 bg-[#EBDCA4] rounded-full overflow-hidden border border-brand-maroon relative">
                  <div className={`h-full bg-brand-maroon ${bahan.width}`}></div>
                  {/* Indikator oranye di ujung bar */}
                  <div className={`absolute top-0 bottom-0 w-2 bg-brand-orange ${bahan.width}`}></div>
                </div>
                <span className="font-mono text-xs font-medium text-brand-maroon w-16 text-right">{bahan.amount}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Laba Rugi */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-brand-orange border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B] text-brand-maroon">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-1">Laba Rugi Hari Ini</p>
            <h2 className="text-4xl font-extrabold font-display mb-2">Rp926.500</h2>
            <p className="text-xs font-medium opacity-80">Laba kotor + PlayBox - pengeluaran</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border-2 border-brand-maroon rounded-2xl p-4 shadow-[2px_2px_0px_#3E1A2B]">
              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1">PLAYBOX</p>
              <h3 className="text-xl font-extrabold font-display text-brand-maroon">Rp240.000</h3>
              <p className="text-[10px] font-medium text-gray-500 mt-1">24 jam sewa</p>
            </div>
            <div className="bg-white border-2 border-brand-maroon rounded-2xl p-4 shadow-[2px_2px_0px_#3E1A2B]">
              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1">PENGELUARAN</p>
              <h3 className="text-xl font-extrabold font-display text-brand-maroon">Rp185.000</h3>
              <p className="text-[10px] font-medium text-gray-500 mt-1">4 catatan</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}