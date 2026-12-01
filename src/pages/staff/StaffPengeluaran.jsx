import React, { useCallback, useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function StaffPengeluaran() {
  const [activeCategory, setActiveCategory] = useState('Bahan baku');

  const categories = ['Bahan baku', 'Kemasan', 'Operasional', 'Gaji', 'Lain-lain'];

  const history = [
    { title: 'Cup 12 oz, 1 sleeve', category: 'KEMASAN', total: 'Rp85.000', initial: 'B' },
    { title: 'Sabun cuci dan tisu', category: 'OPERASIONAL', total: 'Rp45.000', initial: 'R' },
    { title: 'Es batu 4 kg', category: 'BAHAN BAKU', total: 'Rp32.000', initial: 'R' },
    { title: 'Gas LPG 3 kg', category: 'OPERASIONAL', total: 'Rp22.000', initial: 'B' },
  ];

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full overflow-hidden">
      <PageHeader 
        title="Pengeluaran" 
        subtitle="Catat belanja dan biaya harian. Kategori disarankan AI, bisa kamu ubah." 
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        
        {/* KOLOM KIRI (Form) */}
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-4 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl md:text-2xl font-bold text-brand-maroon font-display mb-6">Catat pengeluaran</h2>
            
            {/* Deskripsi */}
            <div className="mb-5">
              <label className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Deskripsi</label>
              <input 
                type="text" 
                placeholder="Beli susu UHT 12 liter" 
                className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
              />
              <p className="mt-1 text-right text-[10px] font-medium text-gray-400">{description.length}/200</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Nominal</label>
                <input 
                  type="text" 
                  placeholder="Rp216.000" 
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] md:text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Tanggal</label>
                <input 
                  type="text" 
                  defaultValue="24 Nov 2026"
                  className="w-full bg-white border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange font-sans"
                />
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <label className="block text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-wide">Kategori</label>
                <span className="flex items-center gap-1 bg-[#EBDCA4] text-brand-maroon text-[9px] md:text-[10px] font-bold px-2 py-0.5 rounded-full border border-brand-maroon">
                  <Sparkles size={10} /> Disarankan AI
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3 py-1.5 md:px-4 md:py-2 rounded-full text-xs md:text-sm font-bold border-2 border-brand-maroon transition-colors ${
                      activeCategory === cat ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Warning Box */}
            <div className="bg-[#FCEAE8] border-2 border-brand-maroon rounded-xl p-3 md:p-4 flex items-start gap-3 mb-8">
              <AlertTriangle size={18} className="text-brand-orange flex-shrink-0 mt-0.5" />
              <p className="text-xs md:text-sm font-medium text-brand-maroon leading-relaxed">
                {activeCategory?.in_hpp
                  ? 'Kategori ini sudah masuk ke HPP lewat resep, jadi tidak dipotong dua kali di laba rugi.'
                  : 'Pengeluaran kategori ini akan mengurangi laba di laporan.'}
              </p>
            </div>

            {/* Tombol Simpan */}
            <button className="w-full bg-brand-orange text-white font-bold text-base md:text-lg py-3 md:py-4 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2">
              <CheckCircle2 size={20} /> Simpan pengeluaran
            </button>
            {saveError && <p role="alert" className="mt-3 text-center text-sm font-bold text-red-600">{saveError}</p>}
            {saved && !saveError && <p role="status" className="mt-3 text-center text-sm font-bold text-green-700">Pengeluaran berhasil dicatat.</p>}
          </div>
        </div>

        {/* KOLOM KANAN (Rekap & Riwayat) */}
        <div className="lg:col-span-1 min-w-0 space-y-6">
          
          {/* Kartu Rekap Putih */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="font-bold text-[10px] md:text-xs tracking-wider uppercase mb-2 text-gray-500">Pengeluaran hari ini</p>
            <h2 className="text-3xl md:text-4xl font-extrabold font-display mb-1 text-brand-maroon break-all">Rp185.000</h2>
            <p className="text-[10px] md:text-xs font-medium text-gray-500">4 catatan · belum termasuk susu UHT</p>
          </div>

          {/* Kartu Riwayat Putih */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-5 md:p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sudah tercatat</h3>
            
            <div className="flex flex-col gap-4">
              {history.map((item, index) => (
                <div key={index} className="flex items-center justify-between border-b border-gray-100 pb-4 last:border-0 last:pb-0 gap-2">
                  
                  {/* Info Kiri - Dikasih min-w-0 biar teksnya bisa wrap/truncate */}
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <span className="text-xs md:text-sm font-bold text-brand-maroon truncate">{item.title}</span>
                    <span className="text-[8px] md:text-[9px] font-bold text-brand-maroon bg-[#FDF8E8] border border-brand-maroon px-2 py-0.5 rounded-full w-fit">
                      {item.category}
                    </span>
                  </div>

                  {/* Nominal & Avatar Kanan */}
                  <div className="flex items-center gap-2 md:gap-3 shrink-0">
                    <span className="font-mono text-xs md:text-sm font-medium text-brand-maroon">
                      {item.total}
                    </span>
                    <div className="w-6 h-6 md:w-7 md:h-7 rounded-full border border-brand-maroon flex items-center justify-center text-[9px] md:text-[10px] font-bold text-brand-maroon bg-white">
                      {item.initial}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
