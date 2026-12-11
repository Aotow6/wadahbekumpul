import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { ChevronDown, ChevronRight } from 'lucide-react';

export default function StaffPanduan() {
  // State untuk mengontrol accordion mana yang terbuka (default: index 0)
  const [openIndex, setOpenIndex] = useState(0);

  const guides = [
    {
      title: 'Catat penjualan di Kasir',
      isAdmin: false,
      content: (
        <ol className="list-decimal list-inside space-y-2 text-xs md:text-sm text-brand-maroon mt-4 ml-1 md:ml-2 font-medium">
          <li>Pilih namamu di layar awal.</li>
          <li>Buka Kasir, ketuk menu yang dipesan.</li>
          <li>Atur jumlah, tambahan shot atau sirup, lalu metode bayar.</li>
          <li>Tekan Simpan Transaksi dan tunggu tanda Berhasil.</li>
        </ol>
      )
    },
    { title: 'Sewa PlayBox', isAdmin: false, content: 'Pilih durasi sewa, masukkan metode pembayaran, lalu simpan.' },
    { title: 'Catat pengeluaran', isAdmin: false, content: 'Masukkan deskripsi belanja, nominal, dan pilih kategorinya.' },
    { title: 'Isi data bahan', isAdmin: true, content: 'Masukkan harga per kemasan dan isi kemasan untuk menghitung HPP.' },
    { title: 'Buat menu dan resep', isAdmin: true, content: 'Tentukan komposisi bahan per cup (contoh: 18g biji kopi).' },
    { title: 'Baca dashboard', isAdmin: true, content: 'Lihat grafik penjualan, laba kotor, dan peringatan data tidak lengkap.' },
  ];

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full overflow-hidden">
      <PageHeader 
        title="Panduan penggunaan" 
        subtitle="" 
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        
        {/* KOLOM KIRI (Accordion) - Tambah min-w-0 biar gak blowout */}
        <div className="lg:col-span-2 min-w-0 space-y-3">
          {guides.map((guide, index) => {
            const isOpen = openIndex === index;
            
            return (
              <div 
                key={index} 
                className={`border-2 border-brand-maroon rounded-2xl overflow-hidden transition-all duration-300 ${
                  isOpen ? 'bg-[#FCEAE8]' : 'bg-white hover:bg-gray-50'
                }`}
              >
                <button 
                  onClick={() => setOpenIndex(isOpen ? -1 : index)}
                  className="w-full flex items-center justify-between p-4 md:p-5 cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 md:gap-4 flex-1 min-w-0 pr-2">
                    
                    {/* FIX: Semua pakai angka sekarang, warnanya menyesuaikan state aktif */}
                    <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center text-xs md:text-sm font-bold flex-shrink-0 border-2 border-brand-maroon transition-colors ${
                      isOpen ? 'bg-brand-orange text-white' : 'bg-transparent text-brand-maroon'
                    }`}>
                      {index + 1}
                    </div>
                    
                    {/* FIX: Layout judul & badge responsif */}
                    <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2">
                      <h3 className="font-bold text-brand-maroon text-sm md:text-lg font-display leading-tight">
                        {guide.title}
                      </h3>
                      {guide.isAdmin && (
                        <span className="bg-[#EBDCA4] border border-brand-maroon text-brand-maroon text-[8px] md:text-[9px] font-bold px-2 py-0.5 rounded-full w-fit shrink-0">
                          KHUSUS ADMIN
                        </span>
                      )}
                    </div>
                  </div>
                  
                  {isOpen ? (
                    <ChevronDown size={20} className="text-brand-maroon shrink-0" />
                  ) : (
                    <ChevronRight size={20} className="text-brand-maroon shrink-0" />
                  )}
                </button>
                
                {/* Isi Konten Accordion */}
                {isOpen && guide.content && (
                  <div className="px-4 md:px-5 pb-5 pt-0 ml-10 md:ml-12">
                    {typeof guide.content === 'string' ? (
                      <p className="text-xs md:text-sm text-brand-maroon font-medium">{guide.content}</p>
                    ) : (
                      guide.content
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* KOLOM KANAN (Alur Satu Hari) - Sticky cuma buat laptop */}
        <div className="lg:col-span-1 min-w-0">
          <div className="bg-brand-maroon text-white rounded-3xl p-5 md:p-8 shadow-[4px_4px_0px_#3E1A2B] lg:sticky lg:top-8">
            <h3 className="text-xs md:text-sm font-bold text-gray-300 uppercase tracking-wider mb-1">Alur Satu Hari</h3>
            <h2 className="text-xl md:text-2xl font-extrabold font-display mb-6">Dari buka sampai tutup</h2>

            <div className="space-y-6">
              {/* Box Awal Hari */}
              <div className="bg-[#EBDCA4] text-brand-maroon p-4 rounded-xl border border-brand-maroon">
                <p className="text-[9px] md:text-[10px] font-extrabold uppercase tracking-wider mb-2">Awal Hari</p>
                <p className="text-xs md:text-sm font-medium leading-relaxed">
                  Admin cek data bahan, menu, dan margin.
                </p>
              </div>

              {/* Box Sepanjang Jam Buka */}
              <div>
                <p className="text-[9px] md:text-[10px] font-extrabold text-gray-400 uppercase tracking-wider mb-2">Sepanjang Jam Buka</p>
                <p className="text-xs md:text-sm font-medium leading-relaxed text-gray-200">
                  Staff pilih nama, catat transaksi, PlayBox, dan pengeluaran.
                </p>
              </div>

              {/* Box Akhir Hari */}
              <div>
                <p className="text-[9px] md:text-[10px] font-extrabold text-gray-400 uppercase tracking-wider mb-2">Akhir Hari</p>
                <p className="text-xs md:text-sm font-medium leading-relaxed text-gray-200">
                  Admin isi kas, baca Beranda, cek Data Tidak Lengkap.
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}