import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, CircleDollarSign, ClipboardList, Coffee, Gamepad2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

const guides = [
  { title: 'Mulai hari operasional', icon: CheckCircle2, content: ['Pastikan daftar menu dan resep sudah lengkap sebelum kasir dibuka.', 'Periksa staff aktif dan pembagian shift di halaman Kelola Staff.', 'Gunakan Beranda untuk melihat ringkasan penjualan dan peringatan data.'] },
  { title: 'Catat transaksi kasir', icon: Coffee, content: ['Di Kasir Admin, mulai shift admin terlebih dahulu. Setelah shift aktif, pilih menu sesuai pesanan lalu cek jumlah dan total.', 'Pilih metode pembayaran yang diterima.', 'Simpan transaksi dan pastikan pesanan tercatat di Riwayat Transaksi. Akhiri shift admin setelah selesai bertugas dan keranjang kosong.'] },
  { title: 'Catat sewa PlayBox', icon: Gamepad2, content: ['Pilih durasi sewa dan metode pembayaran.', 'Total dihitung otomatis berdasarkan tarif per jam.', 'Tandai sesi selesai saat masa sewa sudah berakhir.'] },
  { title: 'Pantau pengeluaran', icon: CircleDollarSign, content: ['Masukkan deskripsi, nominal, tanggal, dan kategori biaya.', 'Bahan baku dan kemasan sudah masuk perhitungan HPP, sehingga jangan dihitung dua kali.', 'Tinjau ringkasan kategori sebelum membaca laba rugi.'] },
  { title: 'Kelola data dan staff', icon: Users, content: ['Lengkapi harga bahan, isi kemasan, serta takaran resep di menu.', 'Cek margin menu dan tindak lanjuti menu yang belum mempunyai resep.', 'Nonaktifkan staff yang sudah tidak bertugas agar tidak muncul pada pilihan peran.'] },
  { title: 'Tutup kas dan baca laporan', icon: ClipboardList, content: ['Hitung uang tunai dan cocokkan dengan data sistem.', 'Tinjau selisih QRIS, transaksi dibatalkan, dan data menu yang belum lengkap.', 'Gunakan Laporan untuk melihat performa periode dan jam ramai.'] },
];

export default function AdminPanduan() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Panduan admin" subtitle="Alur ringkas mengelola operasional Wadah Berkumpul dari awal hingga tutup." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 space-y-3">
          {guides.map((guide, index) => {
            const Icon = guide.icon;
            const isOpen = openIndex === index;
            return (
              <article key={guide.title} className={`border-2 border-brand-maroon rounded-2xl overflow-hidden ${isOpen ? 'bg-[#FCEAE8]' : 'bg-white'}`}>
                <button onClick={() => setOpenIndex(isOpen ? -1 : index)} aria-expanded={isOpen} className="w-full flex items-center justify-between p-4 md:p-5 text-left">
                  <span className="flex items-center gap-3 min-w-0"><span className={`w-9 h-9 rounded-xl border-2 border-brand-maroon flex items-center justify-center shrink-0 ${isOpen ? 'bg-brand-orange text-white' : 'text-brand-maroon'}`}><Icon size={18} /></span><span className="font-bold text-brand-maroon font-display">{guide.title}</span></span>
                  {isOpen ? <ChevronDown size={20} className="text-brand-maroon shrink-0" /> : <ChevronRight size={20} className="text-brand-maroon shrink-0" />}
                </button>
                {isOpen && <ol className="list-decimal list-inside space-y-3 px-5 md:px-8 pb-5 text-sm text-brand-maroon">{guide.content.map((step) => <li key={step}>{step}</li>)}</ol>}
              </article>
            );
          })}
        </section>
        <aside className="bg-brand-maroon text-white rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B] lg:sticky lg:top-8 h-fit">
          <div className="flex items-center gap-2 text-brand-orange mb-2"><BookOpen size={18} /><p className="text-xs font-bold uppercase tracking-wider">Urutan yang disarankan</p></div>
          <h2 className="text-2xl font-extrabold font-display mb-6">Operasional harian</h2>
          <div className="space-y-5">
            {[['Awal hari', 'Cek menu, resep, staff, dan kas awal.'], ['Selama operasional', 'Catat transaksi, sewa PlayBox, dan biaya saat terjadi.'], ['Akhir hari', 'Cocokkan kas, periksa riwayat, lalu tinjau laporan.']].map(([title, body], index) => (
              <div key={title} className="flex gap-3"><span className="w-7 h-7 rounded-full bg-[#EBDCA4] text-brand-maroon flex items-center justify-center font-bold text-xs shrink-0">{index + 1}</span><div><p className="font-bold text-sm">{title}</p><p className="text-xs text-gray-300 mt-1 leading-relaxed">{body}</p></div></div>
            ))}
          </div>
          <div className="border-t border-white/20 mt-6 pt-5">
            <p className="text-xs text-gray-300 mb-3">Akses halaman yang sering dipakai:</p>
            <div className="flex flex-wrap gap-2">
              {[['Menu', '/admin/daftar-menu'], ['Staff', '/admin/kelola-staff'], ['Kas akhir', '/admin/kasir-akhir']].map(([label, to]) => <Link key={to} to={to} className="text-xs font-bold border border-white/40 rounded-full px-3 py-1.5 hover:bg-white/10">{label}</Link>)}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
