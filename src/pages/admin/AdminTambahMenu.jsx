import React, { useState } from 'react';
import { Plus, CheckCircle2, Check } from 'lucide-react';

export default function AdminTambahMenu() {
  const [activeCategory, setActiveCategory] = useState('Kopi');
  const categories = ['Kopi', 'Non-kopi', 'Makanan'];

  // Data dummy bahan resep (hardcode sesuai gambar)
  const resepData = [
    { bahan: 'Biji kopi arabika', hargaKemasan: 'Rp180.000', isiKemasan: '1.000 g', takaran: '18 g', biaya: 'Rp3.240' },
    { bahan: 'Susu UHT', hargaKemasan: 'Rp19.000', isiKemasan: '1 L', takaran: '120 ml', biaya: 'Rp2.280' },
    { bahan: 'Gula aren cair', hargaKemasan: 'Rp40.000', isiKemasan: '1 L', takaran: '20 ml', biaya: 'Rp960' },
    { bahan: 'Es batu', hargaKemasan: 'Rp8.500', isiKemasan: '5 kg', takaran: '100 g', biaya: 'Rp170' },
    { bahan: 'Cup 12 oz + tutup', hargaKemasan: 'Rp100.000', isiKemasan: '100 pcs', takaran: '1 pcs', biaya: 'Rp1.000' },
  ];

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-brand-maroon font-display">Tambah menu & hitung HPP</h1>
          <p className="text-gray-500 mt-1 font-sans">Isi harga bahan dan takaran resep. HPP dan margin muncul otomatis.</p>
        </div>
        <div className="flex items-center gap-2 border-2 border-brand-maroon bg-white px-4 py-2 rounded-full w-fit">
          <span className="text-sm font-bold text-brand-maroon">Sel, 24 Nov 2026</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* KOLOM KIRI (Form & Resep) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* KARTU INFO MENU */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-xl font-bold text-brand-maroon font-display mb-6">Info menu</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">Nama menu</label>
                <input type="text" defaultValue="Kopi Susu Gula Aren" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm font-sans focus:outline-none focus:ring-2 focus:ring-brand-orange" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">Harga jual</label>
                <input type="text" defaultValue="Rp20.000" className="w-full border-2 border-brand-maroon rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-orange" />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-500 mb-2 uppercase tracking-wide">Kategori</label>
              <div className="flex gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-5 py-2 rounded-full text-sm font-bold border-2 border-brand-maroon transition-colors ${
                      activeCategory === cat ? 'bg-brand-maroon text-white' : 'bg-white text-brand-maroon hover:bg-gray-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* KARTU RESEP PER CUP */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-brand-maroon font-display">Resep per cup</h2>
              <span className="text-[10px] font-bold text-brand-maroon bg-[#EBDCA4] border border-brand-maroon px-3 py-1 rounded-full">1 CUP = 1 PORSI</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[600px]">
                <thead>
                  <tr className="text-[9px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200">
                    <th className="pb-3 w-[25%]">Bahan</th>
                    <th className="pb-3 w-[20%]">Harga / Kemasan</th>
                    <th className="pb-3 w-[15%]">Isi Kemasan</th>
                    <th className="pb-3 w-[20%]">Takaran</th>
                    <th className="pb-3 text-right">Biaya</th>
                  </tr>
                </thead>
                <tbody>
                  {resepData.map((item, index) => (
                    <tr key={index} className="border-b border-gray-100 last:border-0">
                      <td className="py-3 text-sm font-bold text-brand-maroon">{item.bahan}</td>
                      
                      <td className="py-3 pr-2">
                        <input type="text" defaultValue={item.hargaKemasan} className="w-full border-2 border-brand-maroon rounded-lg px-2 py-1.5 text-xs font-mono text-center" />
                      </td>
                      
                      <td className="py-3 pr-2">
                        <input type="text" defaultValue={item.isiKemasan} className="w-full border-2 border-brand-maroon rounded-lg px-2 py-1.5 text-xs font-mono text-center" />
                      </td>
                      
                      <td className="py-3 pr-2">
                        <input type="text" defaultValue={item.takaran} className="w-full border-2 border-brand-maroon rounded-lg px-2 py-1.5 text-xs font-mono text-center bg-[#FDF8E8]" />
                      </td>
                      
                      <td className="py-3 text-right font-mono text-sm font-medium text-brand-maroon">
                        {item.biaya}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center mt-6">
              <button className="flex items-center gap-1 text-sm font-bold text-brand-maroon hover:underline">
                <Plus size={16} /> Tambah bahan
              </button>
              <div className="text-right">
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wide mr-2">TOTAL HPP</span>
                <span className="text-xl font-extrabold font-display text-brand-maroon">Rp7.650</span>
              </div>
            </div>
          </div>

        </div>

        {/* KOLOM KANAN (Preview HPP & Simpan) */}
        <div className="lg:col-span-1 space-y-6">
          
          {/* KARTU HPP PER CUP (Maroon) */}
          <div className="bg-brand-maroon text-white rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-2 text-gray-300">HPP PER CUP</p>
            <h2 className="text-4xl font-extrabold font-display mb-6">Rp7.650</h2>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[10px] text-gray-300 mb-1">Harga jual</p>
                <p className="font-mono text-sm">Rp20.000</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[10px] text-gray-300 mb-1">Laba kotor / cup</p>
                <p className="font-mono text-sm text-brand-orange">Rp12.350</p>
              </div>
            </div>

            <div className="mb-2 flex justify-between text-sm font-bold">
              <span>Margin</span>
              <span>61,8%</span>
            </div>
            <div className="w-full h-2 bg-gray-600 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-brand-orange w-[61.8%]"></div>
            </div>
            
            <span className="text-[10px] font-bold text-brand-maroon bg-[#EBDCA4] px-3 py-1 rounded-full w-fit">
              RESEP LENGKAP
            </span>
          </div>

          {/* KARTU SEBELUM DISIMPAN */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sebelum disimpan</h3>
            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className="text-green-600" /> Nama dan harga jual terisi
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className="text-green-600" /> 5 bahan sudah masuk resep
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Check size={14} className="text-green-600" /> Takaran satu satuan dengan kemasan
              </div>
            </div>
          </div>

          {/* TOMBOL AKSI */}
          <div className="space-y-3">
            <button className="w-full bg-brand-orange text-white font-bold text-lg py-3.5 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2">
              <CheckCircle2 size={20} /> Simpan menu
            </button>
            <button className="w-full text-sm font-bold text-gray-500 hover:text-brand-maroon transition-colors">
              Batal
            </button>
            <p className="text-[10px] text-center text-gray-400">Menu yang disimpan langsung muncul di Kasir.</p>
          </div>

        </div>
      </div>
    </div>
  );
}