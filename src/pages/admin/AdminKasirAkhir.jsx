import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/PageHeader';
import DateNavigator from '../../components/DateNavigator';
import MoneyInput from '../../components/MoneyInput';
import { CheckCircle2, Circle, AlertTriangle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../utils/api';
import { formatDate, getTodayDate } from '../../utils/dates';

const money = (value) => `Rp${Math.abs(value).toLocaleString('id-ID')}`;
const signedMoney = (value) => `${value >= 0 ? '+' : '-'}${money(value)}`;
const percentage = (difference, total) => (
  total > 0 ? `${((Math.abs(difference) / total) * 100).toFixed(1).replace('.', ',')}%` : '–'
);
const thresholdLabel = (fraction) => `${(fraction * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;
const timeOf = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

// Aturan sama dengan kolom is_flagged di database: dengan data sistem > 0 dibandingkan persennya,
// kalau data sistem 0 maka hitungan apa pun selain 0 dianggap selisih.
function calcMethod(row, counted) {
  if (!row || counted === '') return { system: row?.system_amount ?? 0, hasCount: false, diff: null, over: false };
  const system = row.system_amount;
  const diff = counted - system;
  const over = system > 0 ? Math.abs(diff) / system > row.threshold_pct : counted !== 0;
  return { system, hasCount: true, diff, over };
}

function StatusBadge({ calc, threshold }) {
  if (!calc.hasCount) {
    return (
      <span className="flex w-fit items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-[9px] font-bold text-gray-500">
        <span className="h-1.5 w-1.5 rounded-full bg-current" /> BELUM DIHITUNG
      </span>
    );
  }
  return (
    <span className={`flex w-fit items-center gap-1 rounded-full border px-3 py-1 text-[9px] font-bold ${calc.over ? 'border-brand-orange bg-[#FCEAE8] text-brand-orange' : 'border-brand-maroon text-brand-maroon'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" /> {calc.over ? `LEBIH DARI ${thresholdLabel(threshold)}` : 'AMAN'}
    </span>
  );
}

export default function AdminKasirAkhir() {
  const [date, setDate] = useState(getTodayDate);
  const [rows, setRows] = useState([]);
  const [cancelledTx, setCancelledTx] = useState([]);
  const [incompleteMenus, setIncompleteMenus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [cashCounted, setCashCounted] = useState('');
  const [qrisCounted, setQrisCounted] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  // Angka sistem, hitungan tersimpan, dan transaksi batal untuk tanggal yang dipilih
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api(`/cash-closings?date=${encodeURIComponent(date)}`),
      api(`/transactions?date=${encodeURIComponent(date)}&status=BATAL`).catch(() => []),
    ])
      .then(([cashRows, cancelledList]) => {
        if (cancelled) return;
        setRows(cashRows);
        setCancelledTx(cancelledList);
        setCashCounted(cashRows.find((row) => row.method === 'Tunai')?.counted_amount ?? '');
        setQrisCounted(cashRows.find((row) => row.method === 'QRIS')?.counted_amount ?? '');
        setLoadError('');
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [date, reloadKey]);

  // Jumlah menu aktif yang resepnya belum lengkap (hanya info, boleh gagal)
  useEffect(() => {
    let cancelled = false;
    api('/menus')
      .then((list) => {
        if (!cancelled) setIncompleteMenus(list.filter((menu) => menu.recipe_status === 'BELUM LENGKAP').length);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const changeDate = (next) => {
    const value = next > getTodayDate() ? getTodayDate() : next; // server menolak tanggal di masa depan
    if (value === date) return;
    setDate(value);
    setLoading(true);
    setLoadError('');
    setSaveError('');
    setJustSaved(false);
  };

  const retryLoad = () => {
    setLoading(true);
    setLoadError('');
    setReloadKey((key) => key + 1);
  };

  const cashRow = rows.find((row) => row.method === 'Tunai');
  const qrisRow = rows.find((row) => row.method === 'QRIS');
  const cash = calcMethod(cashRow, cashCounted);
  const qris = calcMethod(qrisRow, qrisCounted);
  const cashThreshold = cashRow?.threshold_pct ?? 0.02;
  const qrisThreshold = qrisRow?.threshold_pct ?? 0.02;

  const systemTotal = cash.system + qris.system;
  const bothCounted = cash.hasCount && qris.hasCount;
  const countedTotal = bothCounted ? cashCounted + qrisCounted : null;
  const totalDifference = bothCounted ? countedTotal - systemTotal : null;

  const alreadySaved = rows.length > 0 && rows.every((row) => row.counted_amount !== null);
  const dirty = cashCounted !== (cashRow?.counted_amount ?? '') || qrisCounted !== (qrisRow?.counted_amount ?? '');
  const closedAt = rows.map((row) => row.closed_at).filter(Boolean).sort().at(-1);
  const isToday = date === getTodayDate();

  const anyOver = cash.over || qris.over;
  const maybeSwapped = bothCounted && cash.diff * qris.diff < 0
    && Math.abs(cash.diff + qris.diff) <= Math.max(Math.abs(cash.diff), Math.abs(qris.diff)) * 0.1;

  const saveClosing = async () => {
    if (saving) return;
    if (!bothCounted) {
      setSaveError('Isi hitungan tunai dan QRIS dulu.');
      return;
    }
    setSaving(true);
    setSaveError('');
    setJustSaved(false);
    const results = await Promise.allSettled([
      api('/cash-closings', { method: 'POST', body: { date, method: 'Tunai', counted_amount: cashCounted } }),
      api('/cash-closings', { method: 'POST', body: { date, method: 'QRIS', counted_amount: qrisCounted } }),
    ]);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      setSaveError(failed.reason?.message || 'Gagal menyimpan. Coba lagi.');
    } else {
      setJustSaved(true);
      setReloadKey((key) => key + 1); // ambil ulang agar jam penyimpanan dan angka sistem terbaru ikut
    }
    setSaving(false);
  };

  const inputClass = (color) => `w-full rounded-lg border-2 ${color} px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange`;

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <PageHeader
        title="Kas akhir hari"
        subtitle="Hitung uang yang benar-benar kamu terima, lalu cocokkan dengan data sistem."
      />

      <div className="mb-6 max-w-xl">
        <DateNavigator value={date} onChange={changeDate} />
        {!isToday && <p className="mt-2 text-xs font-medium text-gray-500">Menutup kas untuk {formatDate(date)}.</p>}
      </div>

      {loadError && (
        <div role="alert" className="mb-6 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
          <p className="text-sm font-bold text-red-700">{loadError}</p>
          <button type="button" onClick={retryLoad} className="mt-3 rounded-xl border-2 border-brand-maroon bg-white px-4 py-2 text-xs font-bold text-brand-maroon hover:bg-gray-50">Coba lagi</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* KOLOM KIRI (Form Hitung Kas) */}
        <div className="lg:col-span-2">
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 md:p-8 shadow-[4px_4px_0px_#3E1A2B]">
            <h2 className="text-2xl font-bold text-brand-maroon font-display mb-1">{isToday ? 'Hitung kas hari ini' : 'Hitung kas'}</h2>
            <p className="text-sm text-gray-500 font-medium mb-6">
              {loading ? 'Memuat data sistem…' : `Selisih di atas ${thresholdLabel(Math.max(cashThreshold, qrisThreshold))} dari data sistem akan ditandai.`}
            </p>

            {/* SECTION TUNAI */}
            <div className="border-2 border-brand-maroon rounded-2xl p-4 md:p-5 mb-5">
              <div className="flex flex-col md:flex-row justify-between md:items-center mb-4 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg border-2 border-brand-maroon flex items-center justify-center">
                    <span className="font-bold text-brand-maroon font-mono text-sm">Rp</span>
                  </div>
                  <h3 className="font-bold text-lg text-brand-maroon font-display">Tunai</h3>
                </div>
                <StatusBadge calc={cash} threshold={cashThreshold} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Menurut sistem</p>
                  <p className="font-mono text-lg text-gray-600">{money(cash.system)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Yang kamu hitung</p>
                  <MoneyInput
                    aria-label="Tunai yang kamu hitung"
                    placeholder="0"
                    disabled={loading || Boolean(loadError)}
                    value={cashCounted}
                    onChange={(value) => { setCashCounted(value); setJustSaved(false); setSaveError(''); }}
                    className={`${inputClass('border-brand-maroon')} text-brand-maroon`}
                  />
                </div>
                <div className="text-left md:text-right mt-2 md:mt-0">
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Selisih</p>
                  {cash.hasCount ? (
                    <>
                      <p className={`font-mono text-lg font-bold ${cash.diff >= 0 ? 'text-green-600' : 'text-brand-orange'}`}>{signedMoney(cash.diff)}</p>
                      <p className="text-[10px] text-gray-500">{percentage(cash.diff, cash.system)} dari sistem</p>
                    </>
                  ) : (
                    <p className="font-mono text-lg text-gray-400">–</p>
                  )}
                </div>
              </div>

              {cashRow?.cash_expenses > 0 && (
                <p className="mt-4 rounded-xl bg-[#FDF8E8] px-3 py-2 text-xs font-medium leading-relaxed text-brand-maroon">
                  Ada pengeluaran tunai {money(cashRow.cash_expenses)} pada tanggal ini. Angka sistem di atas belum dikurangi pengeluaran itu, jadi kalau dibayar dari laci, hitungan laci wajar lebih kecil sebesar itu.
                </p>
              )}
            </div>

            {/* SECTION QRIS */}
            <div className="border-2 border-brand-orange rounded-2xl p-4 md:p-5 mb-8 relative">
              <div className="flex flex-col md:flex-row justify-between md:items-center mb-4 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg border-2 border-brand-orange flex items-center justify-center">
                    <span className="font-bold text-brand-orange font-mono text-sm">QR</span>
                  </div>
                  <h3 className="font-bold text-lg text-brand-orange font-display">QRIS</h3>
                </div>
                <StatusBadge calc={qris} threshold={qrisThreshold} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mb-4">
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Menurut sistem</p>
                  <p className="font-mono text-lg text-gray-600">{money(qris.system)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Yang kamu hitung</p>
                  <MoneyInput
                    aria-label="QRIS yang kamu hitung"
                    placeholder="0"
                    disabled={loading || Boolean(loadError)}
                    value={qrisCounted}
                    onChange={(value) => { setQrisCounted(value); setJustSaved(false); setSaveError(''); }}
                    className={`${inputClass('border-brand-orange')} text-brand-orange`}
                  />
                </div>
                <div className="text-left md:text-right mt-2 md:mt-0">
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">Selisih</p>
                  {qris.hasCount ? (
                    <>
                      <p className={`font-mono text-lg font-bold ${qris.diff >= 0 ? 'text-green-600' : 'text-brand-orange'}`}>{signedMoney(qris.diff)}</p>
                      <p className="text-[10px] text-gray-500">{percentage(qris.diff, qris.system)} dari sistem</p>
                    </>
                  ) : (
                    <p className="font-mono text-lg text-gray-400">–</p>
                  )}
                </div>
              </div>

              {/* Petunjuk saat ada selisih melebihi batas */}
              {anyOver && (
                <div className="bg-[#FCEAE8] rounded-xl p-3 flex items-start gap-2">
                  <AlertTriangle size={16} className="text-brand-orange flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-brand-maroon font-medium leading-relaxed">
                    Cek <strong>Riwayat Transaksi</strong> dulu.
                    {cancelledTx.length > 0 && ` Ada ${cancelledTx.length} transaksi dibatalkan ${isToday ? 'hari ini' : 'pada tanggal ini'} (${cancelledTx.slice(0, 3).map((tx) => tx.code).join(', ')}${cancelledTx.length > 3 ? ', …' : ''}) yang bisa jadi penyebabnya.`}
                    {maybeSwapped && ' Selisih tunai dan QRIS berlawanan dengan nilai hampir sama, kemungkinan ada transaksi yang salah memilih metode bayar.'}
                  </p>
                </div>
              )}
            </div>

          </div>
        </div>

        {/* KOLOM KANAN (Rekap & Tombol) */}
        <div className="lg:col-span-1 space-y-6">

          {/* Kartu Selisih Total (Maroon) */}
          <div className="bg-brand-maroon text-white rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <p className="text-[10px] font-bold tracking-wider uppercase mb-2 text-gray-300">SELISIH TOTAL</p>
            <h2 className="text-4xl font-extrabold font-display mb-2">{bothCounted ? signedMoney(totalDifference) : '–'}</h2>
            <p className="text-xs font-medium text-gray-300 mb-5">
              {bothCounted ? `${percentage(totalDifference, systemTotal)} dari data sistem.` : 'Isi hitungan tunai dan QRIS untuk melihat selisih.'}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[9px] text-gray-300 mb-1">Data sistem</p>
                <p className="font-mono text-sm">{money(systemTotal)}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3 border border-white/20">
                <p className="text-[9px] text-gray-300 mb-1">Kamu hitung</p>
                <p className="font-mono text-sm">{bothCounted ? money(countedTotal) : '–'}</p>
              </div>
            </div>
          </div>

          {/* Kartu Sebelum Tutup */}
          <div className="bg-white border-2 border-brand-maroon rounded-3xl p-6 shadow-[4px_4px_0px_#3E1A2B]">
            <h3 className="font-bold text-brand-maroon text-lg font-display mb-4">Sebelum tutup</h3>
            <div className="space-y-4 mb-2">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
                {cash.hasCount ? <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" /> : <Circle size={16} className="text-gray-300 flex-shrink-0" />} Kas tunai sudah dihitung
              </div>
              <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
                {qris.hasCount ? <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" /> : <Circle size={16} className="text-gray-300 flex-shrink-0" />} QRIS sudah dihitung
              </div>
              {incompleteMenus !== null && (incompleteMenus > 0 ? (
                <div className="flex items-start gap-2 text-sm font-medium text-gray-600">
                  <AlertTriangle size={16} className="text-brand-orange flex-shrink-0 mt-0.5" />
                  <span>{incompleteMenus} menu belum punya resep lengkap. Laba kotor bisa terlihat lebih besar.</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm font-medium text-gray-600">
                  <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" /> Semua menu aktif punya resep
                </div>
              ))}
            </div>
          </div>

          {/* Tombol Aksi */}
          <div>
            <button
              type="button"
              onClick={saveClosing}
              disabled={saving || loading || Boolean(loadError) || (alreadySaved && !dirty)}
              className="w-full bg-brand-orange text-white font-bold text-lg py-3.5 rounded-xl border-2 border-brand-maroon shadow-[2px_2px_0px_#3E1A2B] hover:bg-opacity-90 flex items-center justify-center gap-2 mb-3 disabled:opacity-60"
            >
              {saving ? 'Menyimpan…' : alreadySaved ? 'Perbarui kas' : `Simpan kas ${isToday ? 'hari ini' : 'tanggal ini'}`}
            </button>
            {saveError && <p role="alert" className="mb-3 text-center text-sm font-bold text-red-600">{saveError}</p>}
            {justSaved && <p role="status" className="mb-3 text-center text-sm font-bold text-green-700">Rekap kas berhasil disimpan.</p>}
            {!justSaved && alreadySaved && !dirty && closedAt && (
              <p role="status" className="mb-3 text-center text-xs font-medium text-gray-500">Tersimpan pukul {timeOf(closedAt)}. Ubah angka lalu tekan Perbarui kas jika ada koreksi.</p>
            )}
            <Link to="/admin/riwayat-kasir-akhir" className="w-full flex justify-center items-center gap-1 text-sm font-bold text-brand-maroon hover:underline mb-2">
              Lihat riwayat kas akhir <ArrowRight size={14} />
            </Link>
            <Link to="/admin/riwayat" className="w-full flex justify-center items-center gap-1 text-sm font-bold text-brand-maroon hover:underline">
              Lihat Riwayat Transaksi <ArrowRight size={14} />
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}