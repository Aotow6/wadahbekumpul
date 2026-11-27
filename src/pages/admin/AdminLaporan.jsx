import React, { useState } from 'react';
import { Download, FileText, Sparkles } from 'lucide-react';
import DateNavigator from '../../components/DateNavigator';
import { formatDate, getTodayDate } from '../../utils/dates';

export default function AdminLaporan() {
  const [reportDate, setReportDate] = useState(getTodayDate);
  const [period, setPeriod] = useState('Bulanan');
  // Data dummy Margin per menu
  const marginData = [
    { name: 'Teh Lemon', margin: '76,4%', width: 'w-[76.4%]', color: 'bg-brand-maroon' },
    { name: 'Americano', margin: '74,4%', width: 'w-[74.4%]', color: 'bg-brand-maroon' },
    { name: 'Kopi Susu Gula Aren', margin: '61,8%', width: 'w-[61.8%]', color: 'bg-brand-maroon' },
    { name: 'Latte', margin: '59,5%', width: 'w-[59.5%]', color: 'bg-brand-maroon' },
    { name: 'Cokelat Dingin', margin: '58,0%', width: 'w-[58%]', color: 'bg-brand-maroon' },
    { name: 'Matcha Latte', margin: '57,5%', width: 'w-[57.5%]', color: 'bg-brand-orange' },
  ];

  // Data dummy Heatmap (7 hari x 13 jam)
  // Kita pakai simulasi warna: bg-krem (sepi), bg-kuning (sedang), bg-oranye (ramai), bg-maroon (paling ramai)
  const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const hours = ['09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21'];
  
  // Matrix warna dummy (0=sepi, 1=sedang, 2=ramai, 3=puncak)
  const heatmapData = [
    [0, 0, 1, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0], // Sen
    [0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0], // Sel
    [0, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0, 0], // Rab
    [0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0], // Kam
    [0, 1, 2, 3, 3, 2, 2, 1, 1, 0, 0, 0, 0], // Jum
    [1, 2, 3, 3, 2, 2, 2, 3, 3, 3, 2, 1, 0], // Sab
    [1, 1, 2, 2, 2, 2, 1, 1, 1, 0, 0, 0, 0], // Min
  ];

  const getHeatmapColor = (val) => {
    switch(val) {
      case 0: return 'bg-[#FDF8E8] border-gray-200'; // Sepi
      case 1: return 'bg-[#EBDCA4] border-[#EBDCA4]'; // Sedang
      case 2: return 'bg-brand-orange border-brand-orange'; // Ramai
      case 3: return 'bg-brand-maroon border-brand-maroon'; // Puncak
      default: return 'bg-[#FDF8E8] border-gray-200';
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      
      {/* HEADER CUSTOM */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-brand-maroon font-display">Laporan & analitik</h1>
          <p className="text-gray-500 mt-1 font-sans">Laporan bulanan, margin tiap menu, dan jam paling ramai.</p>
        </div>
        
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-[360px]">
            <DateNavigator value={reportDate} onChange={setReportDate} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-white border-2 border-brand-maroon rounded-full overflow-hidden">
              {['Bulanan', 'Harian'].map((option) => (
                <button key={option} type="button" onClick={() => setPeriod(option)} className={`px-4 py-1.5 text-sm font-bold ${period === option ? 'bg-brand-maroon text-white' : 'text-brand-maroon hover:bg-gray-50'}`}>{option}</button>
              ))}
            </div>
            <span className="rounded-full border-2 border-brand-maroon bg-white px-4 py-1.5 text-sm font-bold text-brand-maroon">
              {period === 'Bulanan'
                ? formatDate(reportDate, { month: 'long', year: 'numeric' })
                : formatDate(reportDate, { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
            <button className="flex items-center gap-1 text-sm font-bold text-brand-maroon hover:underline px-2">
              <Download size={16} /> PDF
            </button>
            <button className="flex items-center gap-1 text-sm font-bold text-brand-maroon hover:underline px-2">
              <FileText size={16} /> CSV
            </button>
          </div>
        </div>
      </div>

      {/* 4 KARTU KPI ATAS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-brand-orange text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1">Penjualan</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp38,4 jt</h2>
          <p className="text-[10px] opacity-80 font-bold font-mono">Rp38.420.000 · 1012 cup</p>
        </div>

        <div className="bg-white text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">Laba Kotor</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp23,2 jt</h2>
          <p className="text-[10px] font-bold text-gray-500 font-mono">Rp23.150.000 · 60,3% penjualan</p>
        </div>

        <div className="bg-white text-brand-maroon rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">Pengeluaran</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp9,9 jt</h2>
          <p className="text-[10px] font-bold text-gray-500 font-mono">Rp9.870.000 · di luar HPP</p>
        </div>

        <div className="bg-brand-maroon text-white rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-300">Laba Rugi</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">Rp13,3 jt</h2>
          <p className="text-[10px] font-bold text-brand-orange font-mono">Rp13.280.000 · setelah biaya</p>
        </div>
      </div>

      {/* BARIS TENGAH: MARGIN & HEATMAP */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        
        {/* Margin per menu */}
        <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <h3 className="text-lg font-bold text-brand-maroon font-display mb-1">Margin per menu</h3>
          <p className="text-xs text-gray-500 font-medium mb-6">Diurutkan dari yang paling tebal. Menu tanpa resep belum ikut dihitung.</p>
          
          <div className="space-y-4">
            {marginData.map((item, i) => (
              <div key={i} className="flex items-center gap-4">
                <span className="text-sm font-bold text-brand-maroon w-36">{item.name}</span>
                <div className="flex-1 h-3 bg-[#EBDCA4] rounded-full border border-brand-maroon relative overflow-hidden">
                  <div className={`h-full ${item.color} ${item.width}`}></div>
                </div>
                <span className="font-mono text-xs font-medium text-brand-maroon w-12 text-right">{item.margin}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Jam ramai (Heatmap) */}
        <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <h3 className="text-lg font-bold text-brand-maroon font-display mb-1">Jam ramai</h3>
          <p className="text-xs text-gray-500 font-medium mb-4">Jumlah transaksi per jam, 4 minggu terakhir.</p>
          
          <div className="overflow-x-auto custom-scrollbar pb-2">
            <div className="min-w-[400px]">
              {/* Header Jam */}
              <div className="flex ml-8 mb-1">
                {hours.map((h, i) => (
                  <span key={i} className="flex-1 text-center text-[9px] font-bold text-gray-400">{h}</span>
                ))}
              </div>
              
              {/* Grid Heatmap */}
              {heatmapData.map((row, i) => (
                <div key={i} className="flex items-center mb-1">
                  <span className="w-8 text-[9px] font-bold text-gray-400">{days[i]}</span>
                  <div className="flex-1 flex gap-1">
                    {row.map((val, j) => (
                      <div 
                        key={j} 
                        className={`flex-1 aspect-square rounded-[2px] border ${getHeatmapColor(val)}`}
                      ></div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-between items-center mt-4 border-t border-gray-100 pt-3">
            <p className="text-xs font-bold text-brand-maroon">Puncak: Sabtu 17.00–20.00</p>
            <div className="flex items-center gap-1 text-[9px] text-gray-500 font-medium">
              Sepi 
              <div className="flex gap-0.5 ml-1">
                <div className="w-2.5 h-2.5 bg-[#FDF8E8] border border-gray-200 rounded-sm"></div>
                <div className="w-2.5 h-2.5 bg-[#EBDCA4] rounded-sm"></div>
                <div className="w-2.5 h-2.5 bg-brand-orange rounded-sm"></div>
                <div className="w-2.5 h-2.5 bg-brand-maroon rounded-sm"></div>
              </div>
              Ramai
            </div>
          </div>
        </div>

      </div>

      {/* BARIS BAWAH: REKOMENDASI PROMO */}
      <div className="bg-[#FDF8E8] border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h3 className="text-xl font-bold text-brand-maroon font-display">Rekomendasi promo</h3>
            <p className="text-xs text-gray-500 font-medium mt-1">Dihitung dari jam sepi dan margin tiap menu. Kamu yang memutuskan.</p>
          </div>
          <span className="hidden md:flex items-center gap-1 bg-brand-maroon text-white text-[9px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            <Sparkles size={12} className="text-brand-orange" /> Disarankan AI
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1 */}
          <div className="bg-white border-2 border-brand-maroon rounded-2xl p-5 shadow-[2px_2px_0px_#3E1A2B] flex flex-col justify-between">
            <div>
              <h4 className="font-bold text-brand-maroon mb-2 font-display">Happy hour Teh Lemon</h4>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">Jam 15.00–17.00 sepi hampir di semua hari. Diskon Rp2.000 jadi alasan buat mampir.</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-green-600 mb-3">Margin tetap 72,5%</p>
              <button className="border-2 border-brand-maroon rounded-lg px-4 py-1.5 text-sm font-bold text-brand-maroon hover:bg-gray-50 w-full">Pakai promo</button>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white border-2 border-brand-maroon rounded-2xl p-5 shadow-[2px_2px_0px_#3E1A2B] flex flex-col justify-between">
            <div>
              <h4 className="font-bold text-brand-maroon mb-2 font-display">2 Americano, Rp28.000</h4>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">Americano margin-nya 74,4%. Paket berdua ngajak teman datang bareng.</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-green-600 mb-3">Margin paket 70,7%</p>
              <button className="border-2 border-brand-maroon rounded-lg px-4 py-1.5 text-sm font-bold text-brand-maroon hover:bg-gray-50 w-full">Pakai promo</button>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white border-2 border-brand-maroon rounded-2xl p-5 shadow-[2px_2px_0px_#3E1A2B] flex flex-col justify-between">
            <div>
              <h4 className="font-bold text-brand-maroon mb-2 font-display">Matcha Latte jadi Rp25.000</h4>
              <p className="text-xs text-gray-600 mb-4 leading-relaxed">Margin paling tipis di daftar. Naik Rp1.000 tanpa mengubah resep.</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-green-600 mb-3">Margin naik ke 59,2%</p>
              <button className="border-2 border-brand-maroon rounded-lg px-4 py-1.5 text-sm font-bold text-brand-maroon hover:bg-gray-50 w-full">Pakai promo</button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}