"""Pelabelan, transformasi, dan feature engineering untuk model prediksi.

Prinsip anti-kebocoran (data leakage):
1. Setiap fitur untuk tanggal D hanya dihitung dari hari beroperasi SEBELUM D (tidak pernah memakai
   jumlah struk pada tanggal D itu sendiri atau sesudahnya).
2. Pembagian latih/uji berdasarkan URUTAN WAKTU, bukan acak. Data uji selalu lebih baru dari data latih.
3. Ambang label "ramai" adalah angka bisnis yang ditetapkan di depan (bukan dihitung dari data uji).
4. Fungsi `cek_kebocoran` menguji ulang poin 1 secara otomatis.
"""
import numpy as np
import pandas as pd

from .olah_data import URUTAN_JAM

AMBANG_RAMAI = 3            # >= 3 struk dalam satu jam = jam ramai (butuh staf tambahan)
TANGGAL_AWAL_UJI = '2026-10-20'   # disepakati dengan tim Gen AI (47 hari latih, 12 hari uji)
MIN_RIWAYAT = 3             # hari beroperasi minimal sebelum sebuah tanggal boleh dipakai melatih model

FITUR_KALENDER = ['urutan_jam', 'dow', 'is_weekend']
FITUR_PROFIL = ['rata_jam_tipe', 'rata_jam', 'porsi_jam']
FITUR_TREN = ['rata_jam_7hari', 'lag_jam_hari_lalu', 'rata_struk_harian_7', 'struk_hari_lalu']
SEMUA_FITUR_JAM = FITUR_KALENDER + FITUR_PROFIL + FITUR_TREN
KELOMPOK_FITUR = {
    'A. Kalender saja': FITUR_KALENDER,
    'B. Kalender + profil historis': FITUR_KALENDER + FITUR_PROFIL,
    'C. Kalender + profil + tren terbaru (lengkap)': SEMUA_FITUR_JAM,
}

# 'hari_ke' (tren) tetap disimpan di dataset, tetapi tidak dipakai model: dengan 59 hari data, tren mudah
# diekstrapolasi berlebihan oleh model linear.
FITUR_HARIAN = ['dow', 'is_weekend', 'rata_gelas_7', 'gelas_hari_lalu', 'gelas_hari_sama_lalu',
                'rata_gelas_hari_sama', 'n_riwayat']
AKHIR_PENCATATAN_RAPI = '2026-10-08'   # sejak 9 Okt banyak pesanan diinput dalam satu struk


# ---------------------------------------------------------------------------
# Data per jam
# ---------------------------------------------------------------------------
def _fitur_satu_hari(riwayat, tanggal):
    """Fitur untuk semua jam pada `tanggal`, dihitung HANYA dari `riwayat` (hari sebelum tanggal)."""
    dow = tanggal.dayofweek
    weekend = int(dow >= 5)
    baris = pd.DataFrame({'jam': URUTAN_JAM})
    baris['tanggal'] = tanggal
    baris['urutan_jam'] = range(len(URUTAN_JAM))
    baris['dow'] = dow
    baris['is_weekend'] = weekend
    hari_riwayat = np.sort(riwayat['tanggal'].unique())
    baris['n_riwayat'] = len(hari_riwayat)
    if len(hari_riwayat) == 0:
        for k in FITUR_PROFIL + FITUR_TREN:
            baris[k] = 0.0
        return baris

    per_jam = riwayat.groupby('jam')['jumlah_struk'].mean()
    tipe = riwayat[riwayat['is_weekend'] == weekend]
    per_jam_tipe = tipe.groupby('jam')['jumlah_struk'].mean() if len(tipe) else per_jam
    total = riwayat['jumlah_struk'].sum()
    baris['rata_jam'] = baris['jam'].map(per_jam).fillna(0)
    baris['rata_jam_tipe'] = baris['jam'].map(per_jam_tipe).fillna(baris['rata_jam'])
    if total:
        baris['porsi_jam'] = baris['jam'].map(riwayat.groupby('jam')['jumlah_struk'].sum() / total).fillna(0)
    else:
        baris['porsi_jam'] = 0.0

    tujuh = riwayat[riwayat['tanggal'].isin(hari_riwayat[-7:])]
    kemarin = riwayat[riwayat['tanggal'] == hari_riwayat[-1]]
    baris['rata_jam_7hari'] = baris['jam'].map(tujuh.groupby('jam')['jumlah_struk'].mean()).fillna(0)
    baris['lag_jam_hari_lalu'] = baris['jam'].map(kemarin.set_index('jam')['jumlah_struk']).fillna(0)
    baris['rata_struk_harian_7'] = tujuh.groupby('tanggal')['jumlah_struk'].sum().mean()
    baris['struk_hari_lalu'] = kemarin['jumlah_struk'].sum()
    return baris


def buat_fitur_jam(dataset_jam, ambang=AMBANG_RAMAI, tanggal_awal_uji=TANGGAL_AWAL_UJI):
    """dataset_jam (grid hari beroperasi x jam) -> tabel fitur + label + kolom split.

    Fitur tiap tanggal memakai riwayat sampai hari beroperasi sebelumnya (prediksi "satu hari ke depan":
    malam ini memprediksi jam ramai besok).
    """
    d = dataset_jam.copy()
    d['tanggal'] = pd.to_datetime(d['tanggal'])
    tanggal = np.sort(d['tanggal'].unique())
    potongan = [_fitur_satu_hari(d[d['tanggal'] < t], pd.Timestamp(t)) for t in tanggal]
    fitur = pd.concat(potongan, ignore_index=True)
    out = fitur.merge(d[['tanggal', 'jam', 'jumlah_struk', 'omzet_rp', 'qty_item', 'hari']], on=['tanggal', 'jam'])
    # Pelabelan untuk model klasifikasi
    out['ramai'] = (out['jumlah_struk'] >= ambang).astype(int)
    out['split'] = np.where(out['tanggal'] < pd.Timestamp(tanggal_awal_uji), 'train', 'test')
    out['boleh_latih'] = (out['n_riwayat'] >= MIN_RIWAYAT).astype(int)
    kolom = ['tanggal', 'hari', 'jam'] + SEMUA_FITUR_JAM + ['n_riwayat', 'jumlah_struk', 'qty_item', 'omzet_rp',
                                                          'ramai', 'split', 'boleh_latih']
    return out[kolom].sort_values(['tanggal', 'urutan_jam']).reset_index(drop=True)


def fitur_masa_depan(dataset_jam, tanggal_list):
    """Fitur untuk tanggal yang belum terjadi: dihitung dari SELURUH riwayat yang ada (dibekukan
    pada hari terakhir data). Dipakai untuk prediksi 7 hari ke depan dan API."""
    d = dataset_jam.copy()
    d['tanggal'] = pd.to_datetime(d['tanggal'])
    return pd.concat([_fitur_satu_hari(d, pd.Timestamp(t)) for t in tanggal_list], ignore_index=True)


# ---------------------------------------------------------------------------
# Data harian (forecasting kebutuhan gelas)
# ---------------------------------------------------------------------------
def buat_fitur_harian(harian, tanggal_awal_uji=TANGGAL_AWAL_UJI):
    """harian (kalender lengkap) -> fitur forecasting gelas per hari beroperasi."""
    h = harian.copy()
    h['tanggal'] = pd.to_datetime(h['tanggal'])
    op = h[h['beroperasi'] == 1].sort_values('tanggal').reset_index(drop=True)
    mulai = op['tanggal'].min()
    baris = []
    for i, r in op.iterrows():
        lalu = op.iloc[:i]                        # hanya hari beroperasi SEBELUM tanggal ini
        baris.append(_fitur_hari(lalu, r['tanggal'], mulai))
    f = pd.DataFrame(baris)
    f = f.merge(op[['tanggal', 'hari', 'gelas', 'qty_item', 'jumlah_struk', 'omzet_bersih_rp']], on='tanggal')
    f['split'] = np.where(f['tanggal'] < pd.Timestamp(tanggal_awal_uji), 'train', 'test')
    f['boleh_latih'] = (f['n_riwayat'] >= MIN_RIWAYAT).astype(int)
    return f


def _fitur_hari(lalu, tanggal, mulai):
    dow = tanggal.dayofweek
    sama = lalu[lalu['tanggal'].dt.dayofweek == dow]
    return {
        'tanggal': tanggal, 'dow': dow, 'is_weekend': int(dow >= 5), 'hari_ke': (tanggal - mulai).days,
        'rata_gelas_7': lalu['gelas'].tail(7).mean() if len(lalu) else 0.0,
        'gelas_hari_lalu': lalu['gelas'].iloc[-1] if len(lalu) else 0.0,
        'gelas_hari_sama_lalu': sama['gelas'].iloc[-1] if len(sama) else (lalu['gelas'].mean() if len(lalu) else 0.0),
        'rata_gelas_hari_sama': sama['gelas'].mean() if len(sama) else (lalu['gelas'].mean() if len(lalu) else 0.0),
        'n_riwayat': len(lalu),
    }


def fitur_harian_masa_depan(harian, tanggal_list):
    h = harian.copy()
    h['tanggal'] = pd.to_datetime(h['tanggal'])
    op = h[h['beroperasi'] == 1].sort_values('tanggal').reset_index(drop=True)
    return pd.DataFrame([_fitur_hari(op, pd.Timestamp(t), op['tanggal'].min()) for t in tanggal_list])


# ---------------------------------------------------------------------------
# Pemeriksaan kebocoran
# ---------------------------------------------------------------------------
def cek_kebocoran(dataset_jam, tabel_fitur, n_sampel=5, seed=0):
    """Hitung ulang fitur beberapa tanggal acak dengan data yang DIPOTONG sampai sehari sebelumnya.

    Jika fitur sama persis, berarti fitur tidak memakai informasi dari tanggal itu atau masa depan.
    Mengembalikan DataFrame hasil pemeriksaan (kolom `lolos`).
    """
    d = dataset_jam.copy()
    d['tanggal'] = pd.to_datetime(d['tanggal'])
    rng = np.random.default_rng(seed)
    tanggal = np.sort(d['tanggal'].unique())
    pilih = rng.choice(tanggal[1:], size=min(n_sampel, len(tanggal) - 1), replace=False)
    hasil = []
    for t in np.sort(pilih):
        dipotong = d[d['tanggal'] < t]                       # masa depan dihapus total
        ulang = _fitur_satu_hari(dipotong, pd.Timestamp(t)).set_index('jam')[SEMUA_FITUR_JAM]
        asli = tabel_fitur[tabel_fitur['tanggal'] == t].set_index('jam')[SEMUA_FITUR_JAM]
        selisih = float((ulang - asli.loc[ulang.index]).abs().to_numpy().max())
        hasil.append({'tanggal': pd.Timestamp(t).date(), 'selisih_maks': selisih, 'lolos': selisih < 1e-9})
    latih = tabel_fitur[tabel_fitur['split'] == 'train']['tanggal']
    uji = tabel_fitur[tabel_fitur['split'] == 'test']['tanggal']
    hasil.append({'tanggal': 'urutan split', 'selisih_maks': np.nan,
                  'lolos': bool(latih.max() < uji.min()) if len(uji) else True})
    return pd.DataFrame(hasil)
