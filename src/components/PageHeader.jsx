import React from 'react';
import { Calendar } from 'lucide-react';
import CurrentDate from './CurrentDate';

export default function PageHeader({ title, subtitle }) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
      <div>
        {/* Ukuran text dikecilin di HP (text-2xl), baru gede di laptop (md:text-3xl) */}
        <h1 className="text-2xl md:text-3xl font-extrabold text-brand-maroon font-display">{title}</h1>
        {subtitle && (
          <p className="text-sm md:text-base text-gray-500 mt-1 font-sans">{subtitle}</p>
        )}
      </div>
      
      {/* Tombol Tanggal */}
      <div className="flex items-center gap-2 border-2 border-brand-maroon bg-[#FDF8E8] px-4 py-2 rounded-full w-fit">
        <Calendar size={16} className="text-brand-maroon" />
        <CurrentDate className="text-sm font-bold text-brand-maroon font-sans" />
      </div>
    </div>
  );
}