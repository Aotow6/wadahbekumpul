"""API Wadah Berkumpul untuk tim Full-stack (FastAPI).

Menjalankan (dari folder utama proyek):
    pip install fastapi uvicorn
    uvicorn api_ds.main:app --reload --port 8001

Dokumentasi interaktif (bisa dicoba langsung di browser): http://localhost:8001/docs

Data historis CSV dipakai sebagai baseline. Prediksi aplikasi menerima rekap transaksi terbaru dari
backend agar fitur prediksi mengikuti aktivitas di database.
"""
import os
import secrets
import sys
from datetime import date, datetime, timedelta
from functools import lru_cache
from typing import Optional
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.middleware.base import RequestResponseEndpoint
from starlette.responses import JSONResponse, Response

AKAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, AKAR)
from wadah import fitur as F  # noqa: E402
from wadah.model import muat_paket, prediksi_ke_depan, rasio_bahan_per_gelas  # noqa: E402
from wadah.olah_data import buat_dataset_jam, buat_harian  # noqa: E402

DASH = os.path.join(AKAR, 'dashboard')
MAKS_HARI_KE_DEPAN = 30
ZONA_WAKTU_OPERASIONAL = ZoneInfo('Asia/Makassar')


class ForecastDailyRecord(BaseModel):
    tanggal: date
    jumlah_struk: int = Field(ge=0)
    gelas: float
    qty_item: float
    omzet_rp: float


class ForecastHourlyRecord(BaseModel):
    tanggal: date
    jam: int
    jumlah_struk: int = Field(ge=0)
    qty_item: float
    omzet_rp: float


class ForecastHistory(BaseModel):
    covered_from: Optional[date] = None
    data_through: Optional[date] = None
    harian: list[ForecastDailyRecord] = Field(default_factory=list)
    per_jam: list[ForecastHourlyRecord] = Field(default_factory=list)


app = FastAPI(
    title='API Wadah Berkumpul',
    description='Ringkasan penjualan, HPP & margin menu, rekomendasi promo, dan prediksi jam ramai / kebutuhan gelas '
                'untuk aplikasi web Wadah Berkumpul (Capstone A26-CS095, tim Data Science).',
    version='1.0.0',
)
# Izinkan frontend (React/Vue/Next.js di port lain) memanggil API ini saat pengembangan
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_methods=['GET'], allow_headers=['*'])

@app.middleware('http')
async def require_api_key(request: Request, call_next: RequestResponseEndpoint) -> Response:
    if request.url.path in ('/health', '/docs', '/openapi.json', '/redoc'):
        return await call_next(request)
    expected = os.getenv('DATA_SCIENCE_API_KEY')
    if not expected:
        return JSONResponse(status_code=503, content={'detail': 'DATA_SCIENCE_API_KEY belum dikonfigurasi.'})
    supplied = request.headers.get('X-API-Key', '')
    if not secrets.compare_digest(supplied, expected):
        return JSONResponse(status_code=401, content={'detail': 'API key tidak valid atau tidak dikirim.'})
    return await call_next(request)


# ---------------------------------------------------------------------------
# Data dan model (dimuat sekali, lalu disimpan di memori)
# ---------------------------------------------------------------------------
@lru_cache(maxsize=1)
def data():
    item = pd.read_csv(os.path.join(DASH, 'main_data.csv'), parse_dates=['tanggal'])
    struk = pd.read_csv(os.path.join(DASH, 'struk_data.csv'), parse_dates=['tanggal'])
    menu = pd.read_csv(os.path.join(DASH, 'menu_hpp.csv'))
    resep = pd.read_csv(os.path.join(DASH, 'resep_bahan.csv'))
    item_h = item.copy()
    harian = buat_harian(item_h, struk)
    return {'item': item, 'struk': struk, 'menu': menu, 'resep': resep, 'harian': harian,
            'dataset_jam': buat_dataset_jam(struk, harian)}


@lru_cache(maxsize=1)
def paket():
    return muat_paket(AKAR)


def _bersih(df):
    """DataFrame -> list of dict yang aman untuk JSON (tanggal jadi teks, NaN jadi null)."""
    d = df.copy()
    for c in d.columns:
        if pd.api.types.is_datetime64_any_dtype(d[c]):
            d[c] = d[c].dt.strftime('%Y-%m-%d')
    d = d.astype(object).where(pd.notna(d), None)
    return [{k: (v.item() if isinstance(v, np.generic) else v) for k, v in r.items()} for r in d.to_dict('records')]


def _gabungkan_riwayat_db(d, riwayat_db):
    if (riwayat_db.covered_from is None) != (riwayat_db.data_through is None):
        raise HTTPException(422, 'covered_from dan data_through harus diisi bersamaan.')
    if riwayat_db.covered_from is None:
        return d['dataset_jam'], d['harian'], None
    if riwayat_db.covered_from > riwayat_db.data_through:
        raise HTTPException(422, 'covered_from tidak boleh setelah data_through.')

    covered_from = pd.Timestamp(riwayat_db.covered_from)
    data_through = pd.Timestamp(riwayat_db.data_through)
    batas_csv = min(
        pd.Timestamp(F.AKHIR_PENCATATAN_RAPI),
        covered_from - pd.Timedelta(days=1),
    )
    csv_harian = d['harian'][d['harian']['tanggal'] <= batas_csv].copy()
    csv_per_jam = d['dataset_jam'][d['dataset_jam']['tanggal'] <= batas_csv].copy()

    harian_db = pd.DataFrame(
        [{
            'tanggal': pd.Timestamp(row.tanggal),
            'jumlah_struk': row.jumlah_struk,
            'gelas': row.gelas,
            'qty_item': row.qty_item,
            'omzet_bersih_rp': row.omzet_rp,
        } for row in riwayat_db.harian],
        columns=['tanggal', 'jumlah_struk', 'gelas', 'qty_item', 'omzet_bersih_rp'],
    )
    kalender_db = pd.DataFrame({'tanggal': pd.date_range(covered_from, data_through)})
    kalender_db = kalender_db.merge(harian_db, on='tanggal', how='left')
    for kolom in ['jumlah_struk', 'gelas', 'qty_item', 'omzet_bersih_rp']:
        kalender_db[kolom] = kalender_db[kolom].fillna(0)
    kalender_db['laba_kotor_rp'] = 0
    kalender_db['hari'] = kalender_db['tanggal'].dt.day_of_week.map(dict(enumerate(
        ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
    )))
    kalender_db['beroperasi'] = (kalender_db['jumlah_struk'] > 0).astype(int)
    for kolom in ['jumlah_struk', 'gelas', 'qty_item', 'omzet_bersih_rp', 'laba_kotor_rp']:
        kalender_db[kolom] = kalender_db[kolom].round().astype(int)
    harian = pd.concat([csv_harian, kalender_db], ignore_index=True).sort_values('tanggal').reset_index(drop=True)

    jam_db = pd.DataFrame(
        [{
            'tanggal': pd.Timestamp(row.tanggal),
            'jam': row.jam,
            'jumlah_struk': row.jumlah_struk,
            'qty_item': row.qty_item,
            'omzet_rp': row.omzet_rp,
        } for row in riwayat_db.per_jam],
        columns=['tanggal', 'jam', 'jumlah_struk', 'qty_item', 'omzet_rp'],
    )
    hari_beroperasi = kalender_db.loc[kalender_db['beroperasi'] == 1, 'tanggal'].tolist()
    grid_db = pd.MultiIndex.from_product(
        [hari_beroperasi, F.URUTAN_JAM], names=['tanggal', 'jam']
    ).to_frame(index=False)
    grid_db = grid_db.merge(jam_db, on=['tanggal', 'jam'], how='left')
    for kolom in ['jumlah_struk', 'qty_item', 'omzet_rp']:
        grid_db[kolom] = grid_db[kolom].fillna(0)
    grid_db['hari'] = grid_db['tanggal'].dt.day_of_week.map(dict(enumerate(
        ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
    )))
    grid_db['dow'] = grid_db['tanggal'].dt.day_of_week
    grid_db['is_weekend'] = (grid_db['dow'] >= 5).astype(int)
    for kolom in ['jam', 'jumlah_struk', 'qty_item', 'omzet_rp']:
        grid_db[kolom] = grid_db[kolom].round().astype(int)
    dataset_jam = pd.concat([csv_per_jam, grid_db], ignore_index=True).sort_values(
        ['tanggal', 'jam']
    ).reset_index(drop=True)
    return dataset_jam, harian, riwayat_db.data_through


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------
@app.get('/', summary='Info API')
def info():
    h = data()['harian']
    return {'nama': 'API Wadah Berkumpul', 'dokumentasi': '/docs',
            'data_dari': h['tanggal'].min().strftime('%Y-%m-%d'), 'data_sampai': h['tanggal'].max().strftime('%Y-%m-%d'),
            'endpoint': ['/ringkasan', '/harian', '/menu', '/promo', '/pola-jam', '/prediksi/jam', '/prediksi/mingguan']}

@app.get('/health', summary='Cek apakah API aktif')
def health():
    return {'status': 'ok'}


@app.get('/kesehatan', summary='Cek apakah API dan model siap')
def kesehatan():
    p = paket()
    return {'status': 'ok', 'model_regresi': p['regresi']['nama'], 'model_klasifikasi': p['klasifikasi']['nama'],
            'model_harian': p['harian']['nama'], 'model_dilatih_dengan_data_sampai': p['data_sampai']}


@app.get('/ringkasan', summary='Indikator bisnis untuk rentang tanggal')
def ringkasan(mulai: Optional[date] = Query(None, description='YYYY-MM-DD, default awal data'),
              akhir: Optional[date] = Query(None, description='YYYY-MM-DD, default akhir data')):
    d = data()
    item, struk = d['item'], d['struk']
    a = pd.Timestamp(mulai) if mulai else item['tanggal'].min()
    b = pd.Timestamp(akhir) if akhir else item['tanggal'].max()
    it = item[item['tanggal'].between(a, b)]
    st = struk[struk['tanggal'].between(a, b) & (struk['jenis'] == 'Penjualan')]
    if it.empty:
        raise HTTPException(404, 'Tidak ada transaksi pada rentang tanggal ini.')
    omzet = int(it['omzet_bersih_rp'].sum())
    hari = int(st['tanggal'].nunique())
    omzet_hpp = it.loc[it['hpp_rp'].notna(), 'omzet_bersih_rp'].sum()
    per_menu = it.groupby('nama_menu')['qty_bersih'].sum().sort_values(ascending=False)
    jam = st[st['jam_tidak_pasti'] == 0].groupby('jam').size()
    return {
        'mulai': a.strftime('%Y-%m-%d'), 'akhir': b.strftime('%Y-%m-%d'), 'hari_beroperasi': hari,
        'omzet_bersih_rp': omzet, 'rata_omzet_per_hari_rp': round(omzet / hari) if hari else 0,
        'struk_penjualan': int(len(st)), 'item_terjual': int(it['qty_bersih'].sum()), 'gelas': int(it['cup'].sum()),
        'laba_kotor_rp': round(float(it['laba_kotor_rp'].sum())),
        'margin_kotor_pct': round(float(it['laba_kotor_rp'].sum() / omzet_hpp * 100), 1) if omzet_hpp else None,
        'jam_tersibuk': int(jam.idxmax()) if len(jam) else None,
        'menu_terlaris': per_menu.head(3).index.tolist(),
        'porsi_omzet_shift_pct': (st.groupby('shift')['nominal_bersih_rp'].sum() / st['nominal_bersih_rp'].sum() * 100)
        .round(1).to_dict(),
    }


@app.get('/harian', summary='Omzet, struk, dan gelas per tanggal (termasuk hari tanpa transaksi)')
def harian(mulai: Optional[date] = None, akhir: Optional[date] = None):
    h = data()['harian']
    if mulai:
        h = h[h['tanggal'] >= pd.Timestamp(mulai)]
    if akhir:
        h = h[h['tanggal'] <= pd.Timestamp(akhir)]
    return _bersih(h)


@app.get('/menu', summary='Harga jual, HPP, laba, dan margin per menu')
def menu(kategori: Optional[str] = Query(None, description='Kopi, Non-kopi, Camilan, PlayBox, Lainnya')):
    m = data()['menu']
    if kategori:
        m = m[m['kategori_label'].str.lower() == kategori.lower()]
    return _bersih(m)


@app.get('/promo', summary='Matriks menu (popularitas x margin) dan simulasi diskon')
def promo(diskon: float = Query(10, ge=0, lt=100, description='Persen diskon yang disimulasikan')):
    d = data()
    qty = d['item'].groupby('id_menu')['qty_bersih'].sum().rename('qty').reset_index()
    m = d['menu'].merge(qty, on='id_menu')
    m = m[m['kategori_label'].isin(['Kopi', 'Non-kopi']) & m['hpp_rp'].notna()].copy()
    bq, bm = m['qty'].median(), m['margin_pct'].median()
    m['kuadran'] = np.select([(m['qty'] >= bq) & (m['margin_pct'] >= bm), (m['qty'] < bq) & (m['margin_pct'] >= bm),
                              m['qty'] >= bq], ['Andalan', 'Kandidat promo', 'Laris, margin tipis'], 'Perlu evaluasi')
    harga = m['harga_jual_rp'] * (1 - diskon / 100)
    laba = harga - m['hpp_rp']
    m['margin_setelah_diskon_pct'] = (laba / harga * 100).round(1)
    m['kenaikan_qty_impas_pct'] = np.where(laba > 0, ((m['laba_per_porsi_rp'] / laba - 1) * 100).round(1), None)
    m['tepat_di_batas_median'] = (m['margin_pct'] - bm).abs() < 0.05
    kolom = ['nama_menu', 'kategori_label', 'qty', 'harga_jual_rp', 'hpp_rp', 'margin_pct', 'kuadran',
             'margin_setelah_diskon_pct', 'kenaikan_qty_impas_pct', 'tepat_di_batas_median']
    return {'diskon_pct': diskon, 'batas_median_qty': float(bq), 'batas_median_margin_pct': round(float(bm), 2),
            'catatan': 'Menu kandidat promo yang marginnya tepat di batas median (tepat_di_batas_median=true) '
                       'lebih cocok dimasukkan ke paket bundling daripada didiskon.',
            'menu': _bersih(m.sort_values(['kuadran', 'margin_pct'], ascending=[True, False])[kolom])}


@app.get('/pola-jam', summary='Rata-rata struk per jam per hari beroperasi (data historis)')
def pola_jam():
    dj = data()['dataset_jam']
    g = dj.groupby(['is_weekend', 'jam'])['jumlah_struk'].mean().round(3).reset_index()
    g['tipe_hari'] = np.where(g['is_weekend'] == 1, 'Akhir pekan', 'Hari kerja')
    return _bersih(g[['tipe_hari', 'jam', 'jumlah_struk']].rename(columns={'jumlah_struk': 'rata_struk'}))


def _prediksi(tanggal_list, basis):
    d = data()
    rasio = rasio_bahan_per_gelas(d['item'], d['resep'])
    return prediksi_ke_depan(paket(), d['dataset_jam'], d['harian'], tanggal_list, rasio, basis=basis)


def _cek_basis(basis):
    if basis not in ('terkini', 'pencatatan_normal'):
        raise HTTPException(422, "basis harus 'terkini' atau 'pencatatan_normal'.")


@app.get('/prediksi/jam', summary='Prediksi struk per jam dan peluang ramai untuk satu tanggal')
def prediksi_jam(tanggal: date = Query(..., description='Tanggal setelah data terakhir, YYYY-MM-DD'),
                 basis: str = Query('pencatatan_normal', description="'terkini' atau 'pencatatan_normal'")):
    _cek_basis(basis)
    akhir = data()['harian']['tanggal'].max().date()
    if not akhir < tanggal <= akhir + timedelta(days=MAKS_HARI_KE_DEPAN):
        raise HTTPException(422, f'Tanggal harus antara {akhir + timedelta(days=1)} dan '
                                 f'{akhir + timedelta(days=MAKS_HARI_KE_DEPAN)} (maksimal {MAKS_HARI_KE_DEPAN} hari setelah data terakhir).')
    per_jam, per_hari = _prediksi([pd.Timestamp(tanggal)], basis)
    h = _bersih(per_hari)[0]
    h['per_jam'] = _bersih(per_jam.drop(columns=['basis', 'tanggal', 'hari']))
    return h


@app.get('/prediksi/mingguan', summary='Prediksi beberapa hari ke depan (gelas, jam puncak, bahan)')
def prediksi_mingguan(basis: str = Query('pencatatan_normal', description="'terkini' atau 'pencatatan_normal'"),
                      hari: int = Query(7, ge=1, le=MAKS_HARI_KE_DEPAN)):
    _cek_basis(basis)
    return _hasil_prediksi_mingguan(hari, basis)


@app.post('/prediksi/mingguan', summary='Prediksi memakai riwayat CSV dan agregat transaksi database')
def prediksi_mingguan_database(riwayat_db: ForecastHistory,
                               hari: int = Query(7, ge=1, le=MAKS_HARI_KE_DEPAN)):
    return _hasil_prediksi_mingguan(hari, 'terkini', riwayat_db)


def _hasil_prediksi_mingguan(hari, basis, riwayat_db=None):
    d = data()
    model = paket()
    if riwayat_db is None:
        dataset_jam, harian = d['dataset_jam'], d['harian']
        data_through = harian['tanggal'].max()
        data_source = 'csv'
    else:
        dataset_jam, harian, akhir_db = _gabungkan_riwayat_db(d, riwayat_db)
        if akhir_db is None:
            basis = 'pencatatan_normal'
            dataset_jam, harian = d['dataset_jam'], d['harian']
            data_through = min(
                harian['tanggal'].max(),
                pd.Timestamp(F.AKHIR_PENCATATAN_RAPI),
            )
            data_source = 'csv'
        else:
            basis = 'terkini'
            data_through = akhir_db
            data_source = 'csv+database'

    besok = datetime.now(ZONA_WAKTU_OPERASIONAL).date() + timedelta(days=1)
    setelah_data = pd.Timestamp(data_through).date() + timedelta(days=1)
    tanggal_mulai = max(besok, setelah_data)
    tanggal = pd.date_range(tanggal_mulai, periods=hari)
    rasio = rasio_bahan_per_gelas(d['item'], d['resep'])
    per_jam, per_hari = prediksi_ke_depan(model, dataset_jam, harian, tanggal, rasio, basis=basis)
    return {'basis': basis, 'data_source': data_source,
            'data_through': pd.Timestamp(data_through).strftime('%Y-%m-%d'),
            'trained_through': model['data_sampai'],
            'model': {'regression': model['regresi']['nama'],
                      'busy_hour_classification': model['klasifikasi']['nama'],
                      'daily_cup_forecast': model['harian']['nama']},
            'ambang_ramai_struk_per_jam': F.AMBANG_RAMAI,
            'total_gelas': round(float(per_hari['prediksi_gelas'].sum()), 1),
            'harian': _bersih(per_hari.drop(columns='basis')),
            'jam_ramai': _bersih(per_jam.loc[per_jam['ramai'] == 1, ['tanggal', 'hari', 'jam', 'prediksi_struk',
                                                                       'peluang_ramai']])}
