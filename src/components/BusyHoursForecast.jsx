import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../utils/api';
import { formatDate } from '../utils/dates';

const SOURCES = [
  { id: 'ai', label: 'Layanan AI' },
  { id: 'ds', label: 'Model DS' },
];

const LEVELS = {
  sepi: { label: 'Sepi', bar: 'bg-[#FDF8E8] border-gray-300' },
  normal: { label: 'Normal', bar: 'bg-[#EBDCA4] border-[#EBDCA4]' },
  ramai: { label: 'Ramai', bar: 'bg-brand-orange border-brand-orange' },
  sangat_ramai: { label: 'Sangat ramai', bar: 'bg-brand-maroon border-brand-maroon' },
};
const METRIC_LABEL = { transactions: 'transaksi', cups: 'gelas', sales: 'Rp' };

const todayWita = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Makassar' });
const number = (value, digits = 1) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: digits });
const percent = (value) => `${Math.round(Number(value || 0) * 100)}%`;

function friendlyError(err) {
  if (err.status === 422) return 'Riwayat penjualan belum cukup untuk memprediksi tanggal ini. Coba pilih tanggal lain.';
  return err.message || 'Prediksi sedang tidak tersedia.';
}

function AiForecast({ data }) {
  const hours = data.hours || [];
  const metric = data.metric || 'transactions';
  const valueOf = (hour) => hour.expected?.[metric] ?? 0;
  const maxValue = Math.max(...hours.map(valueOf), 1);
  const quality = data.data_quality;
  const accuracy = data.accuracy;
  const betterThanBaseline = accuracy && accuracy.wape < accuracy.baseline_wape;

  return (
    <>
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border-2 border-brand-maroon bg-brand-orange p-4 text-brand-maroon">
          <p className="text-[10px] font-bold uppercase tracking-wider">Puncak diperkirakan</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{data.peak?.label || '-'}</p>
          <p className="text-[10px] font-bold">
            {data.peak ? `± ${number(data.peak.expected)} ${METRIC_LABEL[metric]} per jam` : 'Belum ada puncak'}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-4 text-brand-maroon">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Jendela ramai</p>
          {data.busy_windows?.length ? (
            <ul className="mt-2 space-y-1">
              {data.busy_windows.map((window) => (
                <li key={window.label} className="text-xs font-bold">
                  {window.label} <span className="font-medium text-gray-500">· {LEVELS[window.level]?.label || window.level}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-gray-500">Tidak ada jam yang menonjol.</p>
          )}
        </div>
        <div className="rounded-2xl border-2 border-brand-maroon bg-white p-4 text-brand-maroon">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Kualitas data</p>
          <p className="mt-1 text-sm font-bold">
            {quality ? `${quality.weeks_used} dari ${quality.weeks_requested} minggu dipakai` : '-'}
          </p>
          <p className="text-xs text-gray-500">Keyakinan: <span className="font-bold text-brand-maroon">{quality?.confidence || '-'}</span></p>
        </div>
      </div>

      <div className="overflow-x-auto custom-scrollbar pb-2">
        <div className="flex h-44 min-w-[420px] items-end gap-1">
          {hours.map((hour) => {
            const value = valueOf(hour);
            const level = LEVELS[hour.level] || LEVELS.normal;
            return (
              <div key={hour.hour} className="flex h-full flex-1 flex-col items-center justify-end">
                <span className="mb-1 text-[9px] font-bold text-brand-maroon">{value >= 0.5 ? number(value, 0) : ''}</span>
                <div
                  title={`${hour.label} · ${level.label} · perkiraan ${number(value)} (rentang ${number(hour.range_low)}–${number(hour.range_high)})`}
                  className={`w-full max-w-[26px] rounded-t-sm border-2 ${level.bar}`}
                  style={{ height: `${Math.max(6, (value / maxValue) * 110)}px` }}
                />
                <span className="mt-2 text-[10px] font-bold text-gray-500">{String(hour.hour).padStart(2, '0')}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-medium text-gray-500">
        {Object.values(LEVELS).map((level) => (
          <span key={level.label} className="flex items-center gap-1">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm border ${level.bar}`} /> {level.label}
          </span>
        ))}
        <span>Tinggi batang = perkiraan {METRIC_LABEL[metric]} per jam</span>
      </div>

      {accuracy && (
        <div className="mt-5 rounded-2xl border border-brand-maroon/30 bg-[#FDF8E8] p-4 text-xs leading-relaxed text-brand-maroon">
          <p className="font-bold">Seberapa bisa dipercaya? (uji mundur {accuracy.folds} minggu)</p>
          <p className="mt-1">
            Galat model {percent(accuracy.wape)} dibanding {percent(accuracy.baseline_wape)} bila hanya menyalin minggu lalu.{' '}
            <span className="font-bold">{betterThanBaseline ? 'Model lebih akurat dari baseline.' : 'Model belum lebih baik dari baseline.'}</span>{' '}
            Jam puncak tertebak tepat (±1 jam) pada {percent(accuracy.peak_hit_rate)} minggu uji.
          </p>
          <p className="mt-1 text-[10px] text-gray-500">Bila transaksi per jam hanya 0–5, galat 30–50% masih wajar karena ada keacakan yang tidak bisa diprediksi.</p>
        </div>
      )}
    </>
  );
}

// Tampilan sementara: kolom mengikuti respons layanan DS sampai formatnya dipastikan
function DsForecast({ data }) {
  const rows = Array.isArray(data?.harian) ? data.harian : [];
  if (!rows.length) return <p className="py-8 text-center text-sm text-gray-500">Layanan DS tidak mengirim prediksi harian.</p>;
  const columns = Object.keys(rows[0]).filter((key) => ['string', 'number', 'boolean'].includes(typeof rows[0][key]));
  const cell = (value) => {
    if (typeof value === 'number') return number(value, 2);
    if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
    return value;
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead>
          <tr className="border-b-2 border-gray-100 text-[10px] uppercase tracking-wider text-gray-500">
            {columns.map((key) => <th key={key} className="p-2">{key.replaceAll('_', ' ')}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-gray-100 last:border-0">
              {columns.map((key) => <td key={key} className="p-2 font-mono text-xs text-brand-maroon">{cell(row[key])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[10px] text-gray-500">Kolom mengikuti respons model Data Science.</p>
    </div>
  );
}

export default function BusyHoursForecast({ targetDate }) {
  const [source, setSource] = useState('ai');
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [reloadKey, setReloadKey] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const current = ++requestId.current;
    setState({ loading: true, error: '', data: null });

    const today = todayWita();
    const asOf = targetDate <= today ? targetDate : today;
    const path = source === 'ai'
      ? `/ai/forecast/busy-hours?${new URLSearchParams({ date: targetDate, as_of: asOf })}`
      : '/reports/predictions?days=7';

    api(path)
      .then((data) => {
        if (current === requestId.current) setState({ loading: false, error: '', data });
      })
      .catch((err) => {
        if (current === requestId.current) setState({ loading: false, error: friendlyError(err), data: null });
      });
  }, [source, targetDate, reloadKey]);

  return (
    <section className="mb-6 rounded-3xl border-2 border-brand-maroon bg-white p-6 shadow-[4px_4px_0px_#3E1A2B]">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-brand-maroon">Prediksi jam ramai</h3>
          <p className="mt-1 text-xs font-medium text-gray-500">
            {source === 'ai'
              ? `Dari pola hari yang sama pada minggu-minggu sebelum ${formatDate(targetDate)}.`
              : 'Prediksi beberapa hari ke depan dari model Data Science.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1 rounded-full bg-brand-maroon px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white md:flex">
            <Sparkles size={12} className="text-brand-orange" /> Prediksi
          </span>
          <div className="flex overflow-hidden rounded-full border-2 border-brand-maroon bg-white" role="group" aria-label="Sumber prediksi">
            {SOURCES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSource(item.id)}
                aria-pressed={source === item.id}
                className={`px-4 py-1.5 text-sm font-bold ${source === item.id ? 'bg-brand-maroon text-white' : 'text-brand-maroon hover:bg-gray-50'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            aria-label="Muat ulang prediksi"
            className="rounded-lg border border-brand-maroon bg-white p-2 text-brand-maroon hover:bg-gray-50"
          >
            <RefreshCw size={15} className={state.loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {state.loading && <p className="py-10 text-center text-sm text-gray-500">Menghitung prediksi… layanan yang lama tidak dipakai bisa butuh sekitar satu menit untuk bangun.</p>}

      {state.error && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <p>{state.error}</p>
          <p className="mt-1 text-xs">Bagian laporan lain tetap bisa dipakai.</p>
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="mt-2 font-bold underline">Coba lagi</button>
        </div>
      )}

      {state.data && (source === 'ai' ? <AiForecast data={state.data} /> : <DsForecast data={state.data} />)}
    </section>
  );
}
