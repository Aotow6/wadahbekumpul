import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../utils/api';

const money = (value) => `Rp${Math.round(Number(value) || 0).toLocaleString('id-ID')}`;

// Membalik urutan huruf pada semua teks yang tampil (angka ikut terbalik).
const r = (value) => Array.from(String(value ?? '')).reverse().join('');

export default function AdminBeranda() {
  const [today, setToday] = useState(null);
  const [hourly, setHourly] = useState([]);
  const [report, setReport] = useState(null);
  const [ingredientUsage, setIngredientUsage] = useState([]);
  const [expenseRows, setExpenseRows] = useState([]);
  const [incompleteMenus, setIncompleteMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([
      api('/dashboard/today'),
      api('/dashboard/hourly'),
      api('/reports/summary'),
      api('/reports/ingredient-usage'),
      api('/menus'),
      api('/expenses'),
    ])
      .then(([todayData, hourlyData, reportData, usageData, menus, expenses]) => {
        if (!active) return;
        setToday(todayData);
        setHourly(hourlyData.hours);
        setReport(reportData.days?.find((day) => day.day === todayData.date) || null);
        setIngredientUsage(usageData);
        setIncompleteMenus(menus.filter((menu) => menu.recipe_status === 'BELUM_LENGKAP'));
        setExpenseRows(expenses);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const retryLoad = () => {
    setLoading(true);
    setError('');
    setRefreshKey((value) => value + 1);
  };

  const sales = report?.sales ?? today?.sales ?? 0;
  const hpp = report?.hpp ?? 0;
  const grossProfit = report?.gross_profit ?? 0;
  const transactions = report?.transactions ?? today?.transactions ?? 0;
  const cups = report?.cups ?? today?.cups ?? 0;
  const profitLoss = report?.profit_loss ?? 0;
  const playbox = report?.playbox ?? today?.playbox ?? 0;
  const playboxHours = report?.playbox_hours ?? today?.playbox_hours ?? 0;
  const activeExpenseRows = expenseRows.filter((expense) => expense.status !== 'BATAL');
  const allExpensesTotal = activeExpenseRows.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const averageCups = transactions ? (cups / transactions).toFixed(1) : '0';
  const margin = sales ? ((grossProfit / sales) * 100).toFixed(1) : '0';
  const chartHours = hourly.filter((item) => item.hour >= 8 && item.hour <= 21);
  const maxSales = Math.max(...chartHours.map((item) => item.sales), 1);
  const peakHour = hourly.reduce((peak, item) => (
    !peak || item.sales > peak.sales ? item : peak
  ), null);
  const maxUsage = Math.max(...ingredientUsage.map((item) => Number(item.qty_used)), 1);

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader title={r('Beranda')} subtitle={r('Ringkasan penjualan, modal, dan laba.')} />

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <p>{r(error)}</p>
          <button type="button" onClick={retryLoad} className="mt-2 font-bold underline">{r('Coba lagi')}</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-pink-300 text-pink-900 rounded-2xl p-5 border-2 border-pink-900 shadow-[4px_4px_0px_#831843]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1">{r('Penjualan')}</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">{loading ? r('Memuat...') : r(money(sales))}</h2>
          <p className="text-[10px] opacity-80 font-bold">{loading ? r('Memuat data...') : r(`${transactions} transaksi hari ini`)}</p>
        </div>
        <div className="bg-white text-pink-900 rounded-2xl p-5 border-2 border-pink-900 shadow-[4px_4px_0px_#831843]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">{r('HPP')}</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">{loading ? r('Memuat...') : r(money(hpp))}</h2>
          <p className="text-[10px] font-bold text-gray-500">{r('Dari resep menu terjual')}</p>
        </div>
        <div className="bg-pink-800 text-white rounded-2xl p-5 border-2 border-pink-900 shadow-[4px_4px_0px_#831843]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-pink-200">{r('Laba Kotor')}</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">{loading ? r('Memuat...') : r(money(grossProfit))}</h2>
          <p className="text-[10px] font-bold text-pink-200">{r(`Margin ${margin}%`)}</p>
        </div>
        <div className="bg-white text-pink-900 rounded-2xl p-5 border-2 border-pink-900 shadow-[4px_4px_0px_#831843]">
          <p className="font-bold text-[10px] tracking-wider uppercase mb-1 text-gray-500">{r('Jumlah Cup')}</p>
          <h2 className="text-3xl font-extrabold font-display mb-1">{loading ? r('Memuat...') : r(cups.toLocaleString('id-ID'))}</h2>
          <p className="text-[10px] font-bold text-gray-500">{r(`Rata-rata ${averageCups} cup per transaksi`)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2 bg-white border-2 border-pink-900 rounded-3xl p-6 shadow-[4px_4px_0px_#831843]">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-pink-900 font-display">{r('Penjualan per jam')}</h3>
              <p className="text-xs text-gray-500 font-medium">
                {peakHour?.sales > 0 ? r(`Jam ${String(peakHour.hour).padStart(2, '0')}.00 paling ramai hari ini.`) : r('Belum ada penjualan hari ini.')}
              </p>
            </div>
            <span className="text-[9px] font-bold text-pink-900 bg-pink-50 border border-pink-900 px-2 py-1 rounded-full">
              {r('DALAM RIBU RUPIAH')}
            </span>
          </div>
          <div className="h-48 flex items-end justify-between gap-1 mt-8">
            {chartHours.map((item) => (
              <div key={item.hour} className="flex flex-col items-center flex-1 group">
                <span className="text-[9px] font-bold text-pink-900 mb-1">
                  {item.sales > 0 ? r(Math.round(item.sales / 1000)) : ''}
                </span>
                <div
                  className={`w-full max-w-[24px] rounded-t-sm border-2 border-pink-900 ${
                    peakHour?.hour === item.hour && item.sales > 0 ? 'bg-pink-400' : item.sales > 0 ? 'bg-pink-800' : 'bg-pink-200'
                  }`}
                  style={{ height: `${item.sales > 0 ? Math.max(8, (item.sales / maxSales) * 150) : 8}px` }}
                ></div>
                <span className={`text-[10px] font-bold mt-2 ${peakHour?.hour === item.hour ? 'text-pink-500' : 'text-gray-400'}`}>
                  {r(String(item.hour).padStart(2, '0'))}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-1 bg-pink-300 border-2 border-pink-900 rounded-3xl p-6 shadow-[4px_4px_0px_#831843] text-pink-900">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={20} />
            <h3 className="text-lg font-bold font-display">{r('Data Tidak Lengkap')}</h3>
          </div>
          <p className="text-xs font-medium mb-4 leading-relaxed">
            {incompleteMenus.length
              ? r(`${incompleteMenus.length} menu belum punya resep lengkap, jadi HPP-nya belum terhitung dengan penuh.`)
              : r('Tidak ada menu dengan resep yang belum lengkap.')}
          </p>
          <div className="space-y-2 mb-4">
            {incompleteMenus.slice(0, 6).map((menu) => (
              <div key={menu.id} className="flex items-center justify-between bg-white border-2 border-pink-900 rounded-xl p-2 px-3">
                <span className="text-xs font-bold">{r(menu.name)}</span>
                <span className="text-[9px] font-bold border border-pink-900 px-2 py-0.5 rounded-full">{r('BELUM LENGKAP')}</span>
              </div>
            ))}
          </div>
          <Link to="/admin/daftar-menu" className="w-full bg-pink-300 text-pink-900 font-bold text-sm py-2 rounded-xl border-2 border-pink-900 shadow-[2px_2px_0px_#831843] flex items-center justify-center gap-2">
            <ArrowUpRight size={16} /> {r('Lengkapi resep')}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border-2 border-pink-900 rounded-3xl p-6 shadow-[4px_4px_0px_#831843]">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-pink-900 font-display">{r('Pemakaian bahan')}</h3>
              <p className="text-xs text-gray-500 font-medium">{r('Dihitung dari resep × menu terjual, bukan stok fisik.')}</p>
            </div>
            <span className="text-[9px] font-bold text-pink-900 bg-pink-200 border border-pink-900 px-2 py-1 rounded-full">{r('TEORETIS')}</span>
          </div>
          <div className="space-y-4">
            {ingredientUsage.map((item) => (
              <div key={item.ingredient_id} className="flex items-center gap-4">
                <span className="text-sm font-bold text-pink-900 w-36">{r(item.name)}</span>
                <div className="flex-1 h-3 bg-pink-200 rounded-full overflow-hidden border border-pink-900">
                  <div
                    className="h-full bg-pink-800"
                    style={{ width: `${Math.max(4, (Number(item.qty_used) / maxUsage) * 100)}%` }}
                  ></div>
                </div>
                <span className="font-mono text-xs font-medium text-pink-900 w-20 text-right">
                  {r(`${Number(item.qty_used).toLocaleString('id-ID')} ${item.unit}`)}
                </span>
              </div>
            ))}
            {!loading && ingredientUsage.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-6">{r('Belum ada pemakaian bahan hari ini.')}</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-1 space-y-4">
          <div className="bg-pink-300 border-2 border-pink-900 rounded-3xl p-6 shadow-[4px_4px_0px_#831843] text-pink-900">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-1">{r('Laba Rugi Hari Ini')}</p>
            <h2 className="text-4xl font-extrabold font-display mb-2">{loading ? r('Memuat...') : r(money(profitLoss))}</h2>
            <p className="text-xs font-medium opacity-80">{r('Laba kotor + PlayBox - pengeluaran')}</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border-2 border-pink-900 rounded-2xl p-4 shadow-[2px_2px_0px_#831843]">
              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1">{r('PLAYBOX')}</p>
              <h3 className="text-xl font-extrabold font-display text-pink-900">{r(money(playbox))}</h3>
              <p className="text-[10px] font-medium text-gray-500 mt-1">{r(`${playboxHours} jam sewa`)}</p>
            </div>
            <div className="bg-white border-2 border-pink-900 rounded-2xl p-4 shadow-[2px_2px_0px_#831843]">
              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1">{r('PENGELUARAN')}</p>
              <h3 className="text-xl font-extrabold font-display text-pink-900">{loading ? r('Memuat...') : r(money(allExpensesTotal))}</h3>
              <p className="text-[10px] font-medium text-gray-500 mt-1">
                {loading ? r('Memuat data...') : r(`${activeExpenseRows.length} catatan aktif · semua kategori`)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
