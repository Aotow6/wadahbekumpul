import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatDate, getTodayDate } from '../utils/dates';

export default function DateNavigator({ value, onChange }) {
  const today = getTodayDate();

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Tanggal sebelumnya"
        onClick={() => onChange(addDays(value, -1))}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-brand-maroon bg-white text-brand-maroon hover:bg-gray-50"
      >
        <ChevronLeft size={18} />
      </button>
      <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-brand-maroon bg-white px-3 py-2">
        <CalendarDays size={17} className="shrink-0 text-brand-maroon" />
        <span className="sr-only">Pilih tanggal transaksi</span>
        <input
          type="date"
          value={value}
          onChange={(event) => event.target.value && onChange(event.target.value)}
          className="min-w-0 w-full bg-transparent text-sm font-bold text-brand-maroon outline-none"
        />
      </label>
      <button
        type="button"
        aria-label="Tanggal berikutnya"
        onClick={() => onChange(addDays(value, 1))}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-brand-maroon bg-white text-brand-maroon hover:bg-gray-50"
      >
        <ChevronRight size={18} />
      </button>
      <button
        type="button"
        onClick={() => onChange(today)}
        disabled={value === today}
        className="hidden shrink-0 rounded-xl border-2 border-brand-maroon px-3 py-2 text-xs font-bold text-brand-maroon hover:bg-white disabled:opacity-40 sm:block"
      >
        Hari ini
      </button>
      <span className="sr-only" aria-live="polite">{formatDate(value)}</span>
    </div>
  );
}
