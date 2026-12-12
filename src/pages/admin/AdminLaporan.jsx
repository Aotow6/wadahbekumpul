import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Sparkles } from 'lucide-react';
import DateNavigator from '../../components/DateNavigator';
import { formatDate, getTodayDate } from '../../utils/dates';
import BusyHoursForecast from '../../components/BusyHoursForecast';
import { api } from '../../utils/api';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HOURS = [...Array.from({ length: 15 }, (_, index) => index + 9), 0, 1];
const money = (value) => `Rp${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;

function compactMoney(value) {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1_000_000) {
    return `Rp${(amount / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `Rp${(amount / 1_000).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
  }
  return money(amount);
}

function getDateRange(date, period) {
  if (period === 'Harian') return { from: date, to: date };
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    from: `${year}-${String(month).padStart(2, '0')}-01`,
    to: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function downloadReport(report, period) {
  const rows = [
    ['Jenis', 'Tanggal/Menu', 'Transaksi/Porsi', 'Penjualan/Omzet (Rp)', 'HPP (Rp)', 'Laba (Rp)', 'Margin (%)'],
    ...report.days.map((day) => [
      'Harian', day.day, day.transactions, day.sales, day.hpp, day.gross_profit,
      day.sales ? ((day.gross_profit / day.sales) * 100).toFixed(1) : '',
    ]),
    ...report.menu_margins.map((menu) => [
      'Menu', menu.name, menu.quantity, menu.sales, menu.hpp * menu.quantity,
      menu.margin_rp * menu.quantity, menu.margin_pct,
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `laporan-analitik-${period.toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function MetricCard({ title, value, note, dark = false, accent = false }) {
  const colors = dark
    ? 'bg-brand-maroon text-white'
    : accent
      ? 'bg-brand-orange text-brand-maroon'
      : 'bg-white text-brand-maroon';
  return (
    <div className={`${colors} rounded-2xl p-5 border-2 border-brand-maroon shadow-[4px_4px_0px_#3E1A2B]`}>
      <p className={`font-bold text-[10px] tracking-wider uppercase mb-1 ${dark ? 'text-gray-300' : 'opacity-75'}`}>{title}</p>
      <h2 className="text-2xl sm:text-3xl font-extrabold font-display mb-1">{value}</h2>
      <p className={`text-[10px] font-bold ${dark ? 'text-brand-orange' : 'opacity-75'}`}>{note}</p>
    </div>
  );
}

export default function AdminLaporan() {
  const [reportDate, setReportDate] = useState(getTodayDate);
  const [period, setPeriod] = useState('Bulanan');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [forecast, setForecast] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [forecastError, setForecastError] = useState('');
  const { from: rangeFrom, to: rangeTo } = getDateRange(reportDate, period);

  useEffect(() => {
    let active = true;
    let inFlight = false;

    async function load(initial = false) {
      if (inFlight) return;
      inFlight = true;
      if (initial) {
        setLoading(true);
        setReport(null);
        setError('');
        setLastUpdated(null);
      }

      try {
        const query = new URLSearchParams({ from: rangeFrom, to: rangeTo }).toString();
        const data = await api(`/reports/analytics?${query}`);
        if (active) {
          setReport(data);
          setError('');
          setLastUpdated(new Date());
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    }

    load(true);
    const timer = window.setInterval(() => {
      if (!document.hidden) load();
    }, 15000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [rangeFrom, rangeTo, refreshKey]);

  useEffect(() => {
    let active = true;
    let inFlight = false;

    async function loadForecast(initial = false) {
      if (inFlight) return;
      inFlight = true;
      if (initial) {
        setForecast(null);
        setForecastError('');
        setForecastLoading(true);
      }

      try {
        const data = await api('/reports/predictions?days=7');
        if (active) {
          setForecast(data);
          setForecastError('');
        }
      } catch (err) {
        if (active) setForecastError(err.message);
      } finally {
        inFlight = false;
        if (active) setForecastLoading(false);
      }
    }

    loadForecast(true);
    const timer = window.setInterval(() => {
      if (!document.hidden) loadForecast();
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refreshKey]);

  const totals = report?.totals;
  const dailyRows = useMemo(
    () => [...(report?.days || [])].sort((a, b) => a.day.localeCompare(b.day)),
    [report]
  );
  const marginRows = useMemo(
    () => [...(report?.menu_margins || [])]
      .sort((a, b) => (b.margin_pct ?? -1) - (a.margin_pct ?? -1))
      .slice(0, 8),
    [report]
  );
  const promoCandidates = useMemo(() => {
    const eligible = (report?.menu_margins || []).filter(
      (menu) => ['Kopi', 'Non-kopi'].includes(menu.category) && menu.hpp !== null
    );
    const medianQuantity = median(eligible.map((menu) => menu.quantity));
    const medianMargin = median(eligible.map((menu) => menu.margin_pct ?? 0));
    return eligible
      .filter((menu) => menu.quantity < medianQuantity && menu.margin_pct >= medianMargin)
      .sort((a, b) => b.margin_pct - a.margin_pct)
      .slice(0, 3)
      .map((menu) => {
        const discountedPrice = menu.price * 0.9;
        const discountedProfit = discountedPrice - menu.hpp;
        return {
          ...menu,
          discountedMargin: discountedPrice > 0 ? (discountedProfit / discountedPrice) * 100 : 0,
          breakEvenIncrease: discountedProfit > 0 ? ((menu.margin_rp / discountedProfit) - 1) * 100 : null,
        };
      });
  }, [report]);
  const hourly = report?.hourly || [];
  const peak = hourly.reduce((best, cell) => (
    cell.average_transactions > (best?.average_transactions || 0) ? cell : best
  ), null);
  const peakAverage = peak?.average_transactions || 0;
  const maxDailySales = Math.max(...dailyRows.map((day) => Number(day.sales) || 0), 1);
  const maxMargin = Math.max(...marginRows.map((menu) => Number(menu.margin_pct) || 0), 1);
  const grossMargin = totals?.sales ? ((totals.gross_profit / totals.sales) * 100).toFixed(1) : '0.0';
  const titleRange = period === 'Bulanan'
    ? formatDate(reportDate, { month: 'long', year: 'numeric' })
    : formatDate(reportDate, { day: 'numeric', month: 'short', year: 'numeric' });

  const retryLoad = () => {
    setRefreshKey((value) => value + 1);
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-brand-maroon font-display">Laporan & analitik</h1>
          <p className="text-gray-500 mt-1 font-sans">Penjualan, margin menu, dan pola transaksi dari data operasional.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-[360px]">
            <DateNavigator value={reportDate} onChange={setReportDate} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-white border-2 border-brand-maroon rounded-full overflow-hidden">
              {['Bulanan', 'Harian'].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPeriod(option)}
                  className={`px-4 py-1.5 text-sm font-bold ${period === option ? 'bg-brand-maroon text-white' : 'text-brand-maroon hover:bg-gray-50'}`}
                >
                  {option}
                </button>
              ))}
            </div>
            <span className="rounded-full border-2 border-brand-maroon bg-white px-4 py-1.5 text-sm font-bold text-brand-maroon">
              {titleRange}
            </span>
            <button
              type="button"
              onClick={() => report && downloadReport(report, period)}
              disabled={!report}
              className="flex items-center gap-1 text-sm font-bold text-brand-maroon hover:underline px-2 disabled:opacity-40"
            >
              <Download size={16} /> CSV
            </button>
            <button
              type="button"
              onClick={retryLoad}
              aria-label="Muat ulang laporan"
              className="flex items-center gap-1 rounded-lg border border-brand-maroon bg-white px-3 py-2 text-sm font-bold text-brand-maroon hover:bg-gray-50"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Perbarui
            </button>
          </div>
        </div>
      </div>

      <section className="bg-white border-2 border-brand-maroon rounded-3xl p-5 shadow-[4px_4px_0px_#3E1A2B] mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-brand-maroon font-display">Prediksi 7 hari ke depan</h2>
            <p className="text-xs text-gray-500 mt-1">Diperbarui otomatis tiap 30 detik.</p>
          </div>
        </div>

        {forecastError && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {forecast ? `Gagal memperbarui prediksi: ${forecastError}` : forecastError}
          </div>
        )}
        {forecastLoading && !forecast && <p className="py-5 text-center text-sm text-gray-500">Mengambil prediksi...</p>}
        {!forecastLoading && !forecastError && !forecast && (
          <p className="py-5 text-center text-sm text-gray-500">Belum ada data prediksi.</p>
        )}

        {forecast && (
          <>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mb-4 text-xs text-gray-500">
              <span>Model struk/jam: <b className="text-brand-maroon">{forecast.model.regression}</b></span>
              <span>Model gelas: <b className="text-brand-maroon">{forecast.model.daily_cup_forecast}</b></span>
              <span>Sumber data: <b className="text-brand-maroon">{forecast.data_source === 'csv+database' ? 'CSV + database' : 'CSV historis'}</b></span>
              <span>Data terbaru: <b className="text-brand-maroon">{forecast.data_through || 'belum tersedia'}</b></span>
              <span>Model dilatih sampai: <b className="text-brand-maroon">{forecast.trained_through || 'tidak diketahui'}</b></span>
            </div>
            <p className="mb-3 text-sm font-bold text-brand-maroon">
              Total prediksi: {Number(forecast.total_gelas || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })} gelas dalam 7 hari
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {(forecast.harian || []).map((day) => {
                const busyHours = (forecast.jam_ramai || [])
                  .filter((hour) => hour.tanggal === day.tanggal)
                  .sort((a, b) => Number(b.prediksi_struk) - Number(a.prediksi_struk))
                  .slice(0, 3);
                return (
                  <article key={day.tanggal} className="rounded-2xl border border-brand-maroon/30 bg-[#FDF8E8] p-4">
                    <h3 className="font-bold text-brand-maroon">{day.hari} · {day.tanggal}</h3>
                    <p className="mt-2 text-sm text-gray-700">
                      Prediksi <b>{Number(day.prediksi_gelas).toLocaleString('id-ID', { maximumFractionDigits: 1 })} gelas</b>
                      {' '}· {Number(day.prediksi_struk_harian).toLocaleString('id-ID', { maximumFractionDigits: 1 })} transaksi
                    </p>
                    <p className="mt-1 text-xs text-gray-600">
                      Jam puncak {String(day.jam_puncak).padStart(2, '0')}.00 · {day.jumlah_jam_ramai} jam ramai
                    </p>
                    <p className="mt-2 text-xs text-gray-600">
                      Jam ramai teratas: {busyHours
                        .map((hour) => `${String(hour.jam).padStart(2, '0')}.00`)
                        .join(', ') || 'belum tersedia'}
                    </p>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-gray-500">
        <span>
          {lastUpdated
            ? `Data diperbarui ${lastUpdated.toLocaleTimeString('id-ID')} · otomatis setiap 15 detik`
            : 'Mengambil data analitik...'}
        </span>
        <span>Hanya transaksi selesai · zona waktu WITA</span>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{report ? `Gagal memperbarui data: ${error}` : error}</p>
          {!report && <button type="button" onClick={retryLoad} className="mt-2 font-bold underline">Coba lagi</button>}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard title="Penjualan bersih" value={loading ? 'Memuat...' : compactMoney(totals?.sales)} note={`${(totals?.transactions || 0).toLocaleString('id-ID')} transaksi`} accent />
        <MetricCard title="Laba kotor" value={loading ? 'Memuat...' : compactMoney(totals?.gross_profit)} note={`Margin ${grossMargin}% · penjualan dikurangi HPP`} />
        <MetricCard title="Pengeluaran" value={loading ? 'Memuat...' : compactMoney(totals?.expenses_deducted)} note="Pengeluaran di luar biaya HPP" />
        <MetricCard title="Laba rugi" value={loading ? 'Memuat...' : compactMoney(totals?.profit_loss)} note={`${(totals?.cups || 0).toLocaleString('id-ID')} cup terjual`} dark />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <section className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <h3 className="text-lg font-bold text-brand-maroon font-display mb-1">Margin per menu</h3>
          <p className="text-xs text-gray-500 font-medium mb-6">Menu dengan HPP lengkap, margin per porsi; jumlah terjual mengikuti periode.</p>
          {marginRows.length ? (
            <div className="space-y-4">
              {marginRows.map((menu) => (
                <div key={menu.id} className="grid grid-cols-[minmax(90px,1fr)_2fr_auto] items-center gap-3">
                  <span className="truncate text-sm font-bold text-brand-maroon" title={menu.name}>{menu.name}</span>
                  <div className="h-3 rounded-full border border-brand-maroon bg-[#EBDCA4] overflow-hidden">
                    <div className="h-full bg-brand-maroon" style={{ width: `${Math.max(3, (menu.margin_pct / maxMargin) * 100)}%` }} />
                  </div>
                  <span className="w-16 text-right font-mono text-xs text-brand-maroon">{Number(menu.margin_pct).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%</span>
                  <span className="col-start-2 col-span-2 -mt-2 text-[10px] text-gray-500">
                    {menu.quantity.toLocaleString('id-ID')} terjual · laba/porsi {money(menu.margin_rp)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-gray-500">{loading ? 'Memuat data menu...' : 'Belum ada menu dengan HPP lengkap.'}</p>
          )}
        </section>

        <section className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
          <h3 className="text-lg font-bold text-brand-maroon font-display mb-1">Pola jam ramai</h3>
          <p className="text-xs text-gray-500 font-medium mb-4">Rata-rata transaksi per hari beroperasi menurut hari dan jam.</p>
          <div className="overflow-x-auto custom-scrollbar pb-2">
            <div className="min-w-[590px]">
              <div className="flex ml-9 mb-1">
                {HOURS.map((hour) => (
                  <span key={hour} className="flex-1 text-center text-[9px] font-bold text-gray-400">{String(hour).padStart(2, '0')}</span>
                ))}
              </div>
              {DAYS.map((day, dayIndex) => (
                <div key={day} className="flex items-center mb-1">
                  <span className="w-9 text-[10px] font-bold text-gray-500">{day}</span>
                  <div className="flex flex-1 gap-1">
                    {HOURS.map((hour) => {
                      const cell = hourly.find((value) => value.weekday === dayIndex + 1 && value.hour === hour);
                      const level = cell?.average_transactions || 0;
                      const intensity = peakAverage ? Math.min(level / peakAverage, 1) : 0;
                      const color = intensity > 0.75 ? '#6B263F' : intensity > 0.5 ? '#E07B39' : intensity > 0.2 ? '#EBDCA4' : '#FDF8E8';
                      return (
                        <div
                          key={hour}
                          title={`${day} ${String(hour).padStart(2, '0')}.00 · ${level.toLocaleString('id-ID', { maximumFractionDigits: 1 })} transaksi/hari`}
                          className="flex-1 aspect-square rounded-[2px] border border-gray-200"
                          style={{ backgroundColor: color }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap justify-between items-center gap-2 mt-4 border-t border-gray-100 pt-3">
            <p className="text-xs font-bold text-brand-maroon">
              {peakAverage
                ? `Puncak: ${DAYS[peak.weekday - 1]} ${String(peak.hour).padStart(2, '0')}.00 · ${peakAverage.toLocaleString('id-ID', { maximumFractionDigits: 1 })} transaksi/hari`
                : 'Belum ada transaksi pada periode ini'}
            </p>
            <span className="text-[9px] text-gray-500">Rendah <span className="mx-1 text-[#EBDCA4]">■</span><span className="text-[#E07B39]">■</span><span className="text-[#6B263F]">■</span> Tinggi</span>
          </div>
        </section>
      </div>
      <BusyHoursForecast targetDate={reportDate} />
      <section className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B] mb-6">
        <h3 className="text-lg font-bold text-brand-maroon font-display mb-1">Tren penjualan</h3>
        <p className="text-xs text-gray-500 font-medium mb-6">Omzet harian berdasarkan tanggal transaksi; perbarui otomatis saat ada transaksi baru.</p>
        {dailyRows.length ? (
          <div className="h-56 overflow-x-auto custom-scrollbar">
            <div className="flex h-full min-w-full items-end gap-1 border-b border-l border-gray-200 px-2">
              {dailyRows.map((day) => {
                const sales = Number(day.sales) || 0;
                const barHeight = sales > 0 ? Math.max(3, (sales / maxDailySales) * 175) : 2;
                return (
                  <div key={day.day} className="flex h-full min-w-[12px] flex-1 flex-col items-center justify-end">
                    <div
                      title={`${formatDate(day.day)} · ${money(sales)} · ${day.transactions} transaksi`}
                      className={`w-full max-w-8 rounded-t-sm ${sales ? 'bg-brand-maroon hover:bg-brand-orange' : 'bg-gray-200'}`}
                      style={{ height: `${barHeight}px` }}
                    />
                    <span className="mt-2 text-[9px] text-gray-500">{day.day.slice(-2)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-gray-500">{loading ? 'Memuat tren...' : 'Belum ada transaksi pada periode ini.'}</p>
        )}
      </section>

      <section className="bg-[#FDF8E8] border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
        <div className="flex flex-wrap justify-between items-start gap-3 mb-6">
          <div>
            <h3 className="text-xl font-bold text-brand-maroon font-display">Kandidat promo</h3>
            <p className="text-xs text-gray-500 font-medium mt-1">Heuristik Data Science: penjualan di bawah median, margin minimal median. Simulasi diskon 10%.</p>
          </div>
          <span className="flex items-center gap-1 bg-brand-maroon text-white text-[9px] font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            <Sparkles size={12} className="text-brand-orange" /> Berdasarkan data aktual
          </span>
        </div>
        {promoCandidates.length ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {promoCandidates.map((menu) => (
              <article key={menu.id} className="bg-white border-2 border-brand-maroon rounded-2xl p-5 shadow-[2px_2px_0px_#3E1A2B]">
                <h4 className="font-bold text-brand-maroon mb-2 font-display">{menu.name}</h4>
                <p className="text-xs text-gray-600 mb-4 leading-relaxed">
                  Terjual {menu.quantity.toLocaleString('id-ID')} porsi. Margin per porsi {money(menu.margin_rp)}; setelah diskon 10% menjadi {menu.discountedMargin.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%.
                </p>
                <p className="text-[10px] font-bold text-green-700">
                  {menu.breakEvenIncrease === null
                    ? 'Diskon tidak direkomendasikan: laba per porsi tidak positif.'
                    : `Penjualan perlu naik ${Math.max(0, menu.breakEvenIncrease).toLocaleString('id-ID', { maximumFractionDigits: 0 })}% untuk menjaga laba.`}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-brand-maroon/20 bg-white/70 p-4 text-sm text-gray-600">
            {loading ? 'Menghitung kandidat promo...' : 'Tidak ada kandidat promo pada periode ini. Menu dengan HPP tidak lengkap tidak dinilai.'}
          </p>
        )}
      </section>
    </div>
  );
}
