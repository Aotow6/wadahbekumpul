"""Model prediksi untuk fitur aplikasi Wadah Berkumpul.

Tiga model yang dibangun:
1. REGRESI    : jumlah struk per jam besok          -> fitur "jam ramai" dan jadwal staf
2. KLASIFIKASI: apakah sebuah jam termasuk ramai     -> notifikasi "siapkan staf tambahan"
3. FORECASTING: jumlah gelas per hari ke depan       -> perkiraan kebutuhan gelas dan bahan baku

Cara pakai dari terminal (folder utama proyek):
    python -m wadah.model          # melatih ulang semua model dan membuat prediksi 7 hari ke depan
"""
import json
import os
import warnings

import joblib
import sklearn
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin, RegressorMixin
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import (HistGradientBoostingClassifier, HistGradientBoostingRegressor,
                              RandomForestClassifier, RandomForestRegressor)
from sklearn.linear_model import LogisticRegression, PoissonRegressor, Ridge
from sklearn.metrics import (average_precision_score, f1_score, mean_absolute_error, mean_squared_error,
                             precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from . import fitur as F
from .olah_data import URUTAN_HARI, URUTAN_JAM, proses_data

warnings.filterwarnings('ignore', category=UserWarning)
SEED = 0


# ---------------------------------------------------------------------------
# Baseline sederhana (pembanding wajib)
# ---------------------------------------------------------------------------
class PakaiKolom(BaseEstimator, RegressorMixin):
    """Baseline: prediksi = nilai sebuah kolom fitur (misalnya rata-rata historis jam x tipe hari)."""
    def __init__(self, kolom='rata_jam_tipe'):
        self.kolom = kolom

    def fit(self, X, y=None):
        return self

    def predict(self, X):
        return X[self.kolom].to_numpy(dtype=float)


class AturanJamMalam(BaseEstimator, ClassifierMixin):
    """Baseline klasifikasi dari hasil EDA: jam 20.00-23.59 dianggap ramai."""
    classes_ = np.array([0, 1])

    def fit(self, X, y=None):
        return self

    def predict_proba(self, X):
        jam = np.array(URUTAN_JAM)[X['urutan_jam'].to_numpy(dtype=int)]
        p = np.isin(jam, [20, 21, 22, 23]).astype(float)
        return np.column_stack([1 - p, p])

    def predict(self, X):
        return (self.predict_proba(X)[:, 1] >= 0.5).astype(int)


def _praproses(fitur, linear):
    """Linear: jam & hari di-one-hot, angka distandarkan. Pohon: angka apa adanya."""
    if not linear:
        return 'passthrough'
    kategori = [c for c in ['urutan_jam', 'dow'] if c in fitur]
    angka = [c for c in fitur if c not in kategori]
    bagian = []
    if kategori:
        bagian.append(('kategori', OneHotEncoder(handle_unknown='ignore'), kategori))
    if angka:
        bagian.append(('angka', StandardScaler(), angka))
    return ColumnTransformer(bagian)


def kandidat_regresi(fitur):
    return {
        'Baseline: rata-rata keseluruhan': DummyRegressor(strategy='mean'),
        'Baseline: rata-rata historis jam x tipe hari': PakaiKolom('rata_jam_tipe'),
        'Linear Regression (Ridge)': Pipeline([('prep', _praproses(fitur, True)), ('m', Ridge(alpha=3.0))]),
        'Poisson Regression': Pipeline([('prep', _praproses(fitur, True)),
                                        ('m', PoissonRegressor(alpha=0.3, max_iter=1000))]),
        'Random Forest': RandomForestRegressor(n_estimators=300, min_samples_leaf=8, random_state=SEED, n_jobs=-1),
        'Gradient Boosting (Poisson)': HistGradientBoostingRegressor(loss='poisson', max_depth=3, learning_rate=0.05,
                                                                     max_iter=150, min_samples_leaf=20,
                                                                     random_state=SEED),
    }


def kandidat_klasifikasi(fitur):
    return {
        'Baseline: aturan jam 20.00-23.59': AturanJamMalam(),
        'Logistic Regression': Pipeline([('prep', _praproses(fitur, True)),
                                         ('m', LogisticRegression(class_weight='balanced', C=0.3, max_iter=2000))]),
        'Random Forest': RandomForestClassifier(n_estimators=300, min_samples_leaf=8, class_weight='balanced',
                                                random_state=SEED, n_jobs=-1),
        'Gradient Boosting': HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=150,
                                                            min_samples_leaf=20, class_weight='balanced',
                                                            random_state=SEED),
    }


def kandidat_harian(fitur):
    return {
        'Baseline: rata-rata 7 hari terakhir': PakaiKolom('rata_gelas_7'),
        'Baseline: hari yang sama minggu lalu': PakaiKolom('gelas_hari_sama_lalu'),
        'Baseline: rata-rata per hari (Senin..Minggu)': PakaiKolom('rata_gelas_hari_sama'),
        'Linear Regression (Ridge)': Pipeline([('prep', _praproses(fitur, True)), ('m', Ridge(alpha=10.0))]),
        'Random Forest': RandomForestRegressor(n_estimators=300, min_samples_leaf=4, random_state=SEED, n_jobs=-1),
    }


# ---------------------------------------------------------------------------
# Metrik
# ---------------------------------------------------------------------------
def tepat_jam_puncak(df, kolom_pred='prediksi', top=3):
    """Persentase hari (yang ada transaksinya) ketika jam tersibuk sebenarnya masuk 3 jam teratas prediksi."""
    hasil = []
    for _, g in df.groupby('tanggal'):
        if g['jumlah_struk'].sum() == 0:
            continue
        asli = g.loc[g['jumlah_struk'].idxmax(), 'jam']
        hasil.append(asli in g.nlargest(top, kolom_pred)['jam'].tolist())
    return float(np.mean(hasil) * 100) if hasil else np.nan


def metrik_regresi(y, p):
    return {'MAE': mean_absolute_error(y, p), 'RMSE': float(np.sqrt(mean_squared_error(y, p)))}


def metrik_klasifikasi(y, prob, ambang):
    pred = (prob >= ambang).astype(int)
    satu_kelas = len(np.unique(y)) < 2
    return {'Precision': precision_score(y, pred, zero_division=0), 'Recall': recall_score(y, pred, zero_division=0),
            'F1': f1_score(y, pred, zero_division=0),
            'ROC-AUC': np.nan if satu_kelas else roc_auc_score(y, prob),
            'PR-AUC': np.nan if satu_kelas else average_precision_score(y, prob)}


# ---------------------------------------------------------------------------
# Pembagian waktu untuk validasi silang di dalam data latih
# ---------------------------------------------------------------------------
def lipatan_waktu(tanggal_latih, n_lipatan=4, panjang=7):
    """Walk-forward: latih pada hari sebelum blok, uji pada blok 7 hari berikutnya (tanpa acak)."""
    hari = np.sort(pd.Series(tanggal_latih).unique())
    lipatan = []
    for i in range(n_lipatan, 0, -1):
        akhir = len(hari) - (i - 1) * panjang
        awal = akhir - panjang
        if awal <= F.MIN_RIWAYAT + 7:
            continue
        lipatan.append((hari[:awal], hari[awal:akhir]))
    return lipatan


def _latih_prediksi(model, X_latih, y_latih, X_uji, proba=False):
    model.fit(X_latih, y_latih)
    if proba:
        return model.predict_proba(X_uji)[:, 1]
    return np.clip(model.predict(X_uji), 0, None)


def bandingkan_regresi(tabel, fitur, target='jumlah_struk'):
    """Validasi silang waktu di data latih + evaluasi sekali di data uji untuk semua kandidat regresi."""
    latih = tabel[(tabel['split'] == 'train') & (tabel['boleh_latih'] == 1)]
    uji = tabel[tabel['split'] == 'test']
    baris, prediksi_uji = [], {}
    for nama, model in kandidat_regresi(fitur).items():
        cv = []
        for hari_latih, hari_uji in lipatan_waktu(latih['tanggal']):
            a = latih[latih['tanggal'].isin(hari_latih)]
            b = latih[latih['tanggal'].isin(hari_uji)]
            p = _latih_prediksi(model, a[fitur], a[target], b[fitur])
            cv.append(mean_absolute_error(b[target], p))
        p = _latih_prediksi(model, latih[fitur], latih[target], uji[fitur])
        prediksi_uji[nama] = p
        m = metrik_regresi(uji[target], p)
        baris.append({'model': nama, 'MAE_CV_latih': np.mean(cv), 'MAE_uji': m['MAE'], 'RMSE_uji': m['RMSE'],
                      'tepat_jam_puncak_top3_pct': tepat_jam_puncak(uji.assign(prediksi=p))})
    return pd.DataFrame(baris), prediksi_uji


def bandingkan_klasifikasi(tabel, fitur):
    latih = tabel[(tabel['split'] == 'train') & (tabel['boleh_latih'] == 1)]
    uji = tabel[tabel['split'] == 'test']
    baris, prob_uji, ambang_dipilih = [], {}, {}
    for nama, model in kandidat_klasifikasi(fitur).items():
        # Ambang peluang dipilih dari validasi silang di data latih (memaksimalkan F1), bukan dari data uji
        y_cv, p_cv = [], []
        for hari_latih, hari_uji in lipatan_waktu(latih['tanggal']):
            a = latih[latih['tanggal'].isin(hari_latih)]
            b = latih[latih['tanggal'].isin(hari_uji)]
            if a['ramai'].nunique() < 2:
                continue
            p_cv.append(_latih_prediksi(model, a[fitur], a['ramai'], b[fitur], proba=True))
            y_cv.append(b['ramai'].to_numpy())
        y_cv, p_cv = np.concatenate(y_cv), np.concatenate(p_cv)
        kandidat_ambang = np.round(np.arange(0.1, 0.91, 0.05), 2)
        f1 = [f1_score(y_cv, (p_cv >= a).astype(int), zero_division=0) for a in kandidat_ambang]
        ambang = 0.5 if nama.startswith('Baseline') else float(kandidat_ambang[int(np.argmax(f1))])
        ambang_dipilih[nama] = ambang
        p = _latih_prediksi(model, latih[fitur], latih['ramai'], uji[fitur], proba=True)
        prob_uji[nama] = p
        m_cv = metrik_klasifikasi(y_cv, p_cv, ambang)
        m = metrik_klasifikasi(uji['ramai'], p, ambang)
        baris.append({'model': nama, 'ambang_peluang': ambang, 'F1_CV_latih': m_cv['F1'],
                      **{f'{k}_uji': v for k, v in m.items()}})
    return pd.DataFrame(baris), prob_uji, ambang_dipilih


def bandingkan_harian(tabel_harian, fitur=None, target='gelas'):
    fitur = fitur or F.FITUR_HARIAN
    latih = tabel_harian[(tabel_harian['split'] == 'train') & (tabel_harian['boleh_latih'] == 1)]
    uji = tabel_harian[tabel_harian['split'] == 'test']
    baris, pred = [], {}
    for nama, model in kandidat_harian(fitur).items():
        cv = []
        for hari_latih, hari_uji in lipatan_waktu(latih['tanggal'], n_lipatan=4, panjang=5):
            a = latih[latih['tanggal'].isin(hari_latih)]
            b = latih[latih['tanggal'].isin(hari_uji)]
            cv.append(mean_absolute_error(b[target], _latih_prediksi(model, a[fitur], a[target], b[fitur])))
        p = _latih_prediksi(model, latih[fitur], latih[target], uji[fitur])
        pred[nama] = p
        m = metrik_regresi(uji[target], p)
        baris.append({'model': nama, 'MAE_CV_latih': np.mean(cv), 'MAE_uji': m['MAE'], 'RMSE_uji': m['RMSE'],
                      'total_prediksi': p.sum(), 'total_aktual': uji[target].sum()})
    return pd.DataFrame(baris), pred


def ablation_fitur(tabel, model_nama='Poisson Regression'):
    """Pengaruh feature engineering: model yang sama dilatih dengan kelompok fitur berbeda."""
    latih = tabel[(tabel['split'] == 'train') & (tabel['boleh_latih'] == 1)]
    uji = tabel[tabel['split'] == 'test']
    baris = []
    for kelompok, fitur in F.KELOMPOK_FITUR.items():
        for nama in [model_nama, 'Random Forest']:
            model = kandidat_regresi(fitur)[nama]
            cv = []
            for hari_latih, hari_uji in lipatan_waktu(latih['tanggal']):
                a = latih[latih['tanggal'].isin(hari_latih)]
                b = latih[latih['tanggal'].isin(hari_uji)]
                cv.append(mean_absolute_error(b['jumlah_struk'], _latih_prediksi(model, a[fitur], a['jumlah_struk'], b[fitur])))
            p = _latih_prediksi(model, latih[fitur], latih['jumlah_struk'], uji[fitur])
            baris.append({'kelompok_fitur': kelompok, 'model': nama, 'jumlah_fitur': len(fitur),
                          'MAE_CV_latih': np.mean(cv), 'MAE_uji': mean_absolute_error(uji['jumlah_struk'], p),
                          'tepat_jam_puncak_top3_pct': tepat_jam_puncak(uji.assign(prediksi=p))})
    return pd.DataFrame(baris)


def pentingnya_fitur(tabel, fitur, n_ulang=10):
    """Permutation importance di data uji: seberapa naik MAE jika satu fitur diacak."""
    from sklearn.inspection import permutation_importance
    latih = tabel[(tabel['split'] == 'train') & (tabel['boleh_latih'] == 1)]
    uji = tabel[tabel['split'] == 'test']
    model = RandomForestRegressor(n_estimators=300, min_samples_leaf=8, random_state=SEED, n_jobs=-1)
    model.fit(latih[fitur], latih['jumlah_struk'])
    r = permutation_importance(model, uji[fitur], uji['jumlah_struk'], scoring='neg_mean_absolute_error',
                               n_repeats=n_ulang, random_state=SEED)
    return (pd.DataFrame({'fitur': fitur, 'kenaikan_MAE': r.importances_mean, 'std': r.importances_std})
            .sort_values('kenaikan_MAE', ascending=False).reset_index(drop=True))


# ---------------------------------------------------------------------------
# Melatih model final dan membuat prediksi untuk aplikasi
# ---------------------------------------------------------------------------
def _pilih(df, kolom='MAE_CV_latih', kecil=True):
    kandidat = df[~df['model'].str.startswith('Baseline')]
    return kandidat.sort_values(kolom, ascending=kecil).iloc[0]['model']


def label_keramaian(n):
    if n >= F.AMBANG_RAMAI:
        return 'Ramai'
    if n >= 1:
        return 'Sedang'
    return 'Sepi'


def prediksi_ke_depan(paket, dataset_jam, harian, tanggal_list, rasio_bahan=None, basis='terkini'):
    """Prediksi per jam dan per hari untuk tanggal yang diminta memakai model yang sudah dilatih.

    basis='terkini'          : fitur riwayat dihitung dari seluruh data sampai hari terakhir.
    basis='pencatatan_normal': fitur riwayat hanya dari periode pencatatan rapi (sampai 8 Okt 2026),
                               sebagai skenario "jika kasir mencatat satu pesanan = satu struk".
    """
    if basis == 'pencatatan_normal':
        batas = pd.Timestamp(F.AKHIR_PENCATATAN_RAPI)
        dataset_jam = dataset_jam[pd.to_datetime(dataset_jam['tanggal']) <= batas]
        harian = harian[pd.to_datetime(harian['tanggal']) <= batas]
    fj = F.fitur_masa_depan(dataset_jam, tanggal_list)
    reg, kls = paket['regresi'], paket['klasifikasi']
    fj['prediksi_struk'] = np.clip(reg['model'].predict(fj[reg['fitur']]), 0, None).round(2)
    fj['peluang_ramai'] = kls['model'].predict_proba(fj[kls['fitur']])[:, 1].round(3)
    fj['ramai'] = (fj['peluang_ramai'] >= kls['ambang_peluang']).astype(int)
    # 3 jam dengan prediksi tertinggi tiap hari ditandai, agar aplikasi selalu bisa menunjukkan jam tersibuk
    fj['peringkat_hari_ini'] = fj.groupby('tanggal')['prediksi_struk'].rank(ascending=False, method='first').astype(int)
    fj['label'] = np.select([fj['ramai'] == 1, (fj['peringkat_hari_ini'] <= 3) | (fj['prediksi_struk'] >= 1)],
                            ['Ramai', 'Sedang'], 'Sepi')
    fj['hari'] = fj['tanggal'].dt.dayofweek.map(dict(enumerate(URUTAN_HARI)))
    per_jam = fj[['tanggal', 'hari', 'jam', 'prediksi_struk', 'peluang_ramai', 'ramai', 'peringkat_hari_ini',
                  'label']].copy()
    per_jam.insert(0, 'basis', basis)

    fh = F.fitur_harian_masa_depan(harian, tanggal_list)
    hr = paket['harian']
    fh['prediksi_gelas'] = np.clip(hr['model'].predict(fh[hr['fitur']]), 0, None).round(1)
    fh['hari'] = fh['tanggal'].dt.dayofweek.map(dict(enumerate(URUTAN_HARI)))
    puncak = per_jam.loc[per_jam.groupby('tanggal')['prediksi_struk'].idxmax(), ['tanggal', 'jam']]
    fh = fh.merge(puncak.rename(columns={'jam': 'jam_puncak'}), on='tanggal')
    fh = fh.merge(per_jam.groupby('tanggal')['prediksi_struk'].sum().round(1).rename('prediksi_struk_harian'),
                  on='tanggal')
    fh = fh.merge(per_jam.groupby('tanggal')['ramai'].sum().rename('jumlah_jam_ramai'), on='tanggal')
    per_hari = fh[['tanggal', 'hari', 'prediksi_gelas', 'prediksi_struk_harian', 'jam_puncak', 'jumlah_jam_ramai']].copy()
    for nama, rasio in (rasio_bahan or {}).items():
        per_hari[nama] = (per_hari['prediksi_gelas'] * rasio['per_gelas']).round(0)
    per_hari.insert(0, 'basis', basis)
    return per_jam, per_hari


def rasio_bahan_per_gelas(item, resep_bahan, bahan=('Biji kopi', 'Susu UHT', 'Krimer bubuk')):
    """Rata-rata pemakaian bahan utama per gelas dari campuran menu yang terjual (untuk belanja)."""
    qty = item.groupby('id_menu')['qty_bersih'].sum().rename('qty').reset_index()
    pakai = qty.merge(resep_bahan, on='id_menu')
    pakai['jumlah'] = pakai['qty'] * pakai['takaran_per_porsi']
    gelas = item['cup'].sum()
    hasil = {}
    for b in bahan:
        baris = pakai[pakai['nama_bahan'] == b]
        if len(baris) and gelas:
            satuan = baris['satuan_pakai'].iloc[0]
            hasil[f'perkiraan_{b.lower().replace(" ", "_")}_{satuan}'] = {'per_gelas': baris['jumlah'].sum() / gelas}
    return hasil


def latih_semua(akar, simpan=True, hasil_olah=None, hari_ke_depan=7, verbose=True):
    """Pipeline lengkap: olah data -> fitur -> bandingkan model -> latih model final -> prediksi -> simpan."""
    data_dir = os.path.join(akar, 'data')
    h = hasil_olah or proses_data([os.path.join(data_dir, 'dataset_wadah_berkumpul.xlsx')], data_dir)
    tabel = F.buat_fitur_jam(h['dataset_jam'])
    tabel_harian = F.buat_fitur_harian(h['harian'])
    fitur = F.SEMUA_FITUR_JAM

    hasil_reg, _ = bandingkan_regresi(tabel, fitur)
    hasil_kls, _, ambang = bandingkan_klasifikasi(tabel, fitur)
    hasil_hr, _ = bandingkan_harian(tabel_harian)
    nama_reg, nama_kls, nama_hr = _pilih(hasil_reg), _pilih(hasil_kls, 'F1_CV_latih', False), _pilih(hasil_hr)

    # Model final dilatih ulang dengan SEMUA data (latih + uji) karena data uji adalah data terbaru
    semua = tabel[tabel['boleh_latih'] == 1]
    semua_h = tabel_harian[tabel_harian['boleh_latih'] == 1]
    akhir = pd.Timestamp(h['harian']['tanggal'].max())
    paket = {
        'regresi': {'nama': nama_reg, 'fitur': fitur,
                    'model': kandidat_regresi(fitur)[nama_reg].fit(semua[fitur], semua['jumlah_struk'])},
        'klasifikasi': {'nama': nama_kls, 'fitur': fitur, 'ambang_peluang': ambang[nama_kls],
                        'ambang_struk': F.AMBANG_RAMAI,
                        'model': kandidat_klasifikasi(fitur)[nama_kls].fit(semua[fitur], semua['ramai'])},
        'harian': {'nama': nama_hr, 'fitur': F.FITUR_HARIAN,
                   'model': kandidat_harian(F.FITUR_HARIAN)[nama_hr].fit(semua_h[F.FITUR_HARIAN], semua_h['gelas'])},
        'data_sampai': akhir.strftime('%Y-%m-%d'),
        'versi_sklearn': sklearn.__version__,
    }
    tanggal_depan = pd.date_range(akhir + pd.Timedelta(days=1), periods=hari_ke_depan)
    rasio = rasio_bahan_per_gelas(h['item'], h['resep_bahan'])
    hasil_pred = [prediksi_ke_depan(paket, h['dataset_jam'], h['harian'], tanggal_depan, rasio, basis=b)
                  for b in ('terkini', 'pencatatan_normal')]
    per_jam = pd.concat([a for a, _ in hasil_pred], ignore_index=True)
    per_hari = pd.concat([b for _, b in hasil_pred], ignore_index=True)

    metrik = pd.concat([hasil_reg.assign(tugas='Regresi: struk per jam'),
                        hasil_kls.assign(tugas='Klasifikasi: jam ramai'),
                        hasil_hr.assign(tugas='Forecasting: gelas per hari')], ignore_index=True)
    ringkas = {
        'data_sampai': paket['data_sampai'], 'hari_beroperasi': int(h['harian']['beroperasi'].sum()),
        'model_regresi': nama_reg, 'model_klasifikasi': nama_kls, 'model_harian': nama_hr,
        'ambang_ramai_struk_per_jam': F.AMBANG_RAMAI, 'ambang_peluang_ramai': ambang[nama_kls],
        'mae_uji_regresi': float(hasil_reg.set_index('model').loc[nama_reg, 'MAE_uji']),
        'mae_uji_baseline': float(hasil_reg.set_index('model').loc['Baseline: rata-rata historis jam x tipe hari', 'MAE_uji']),
        'f1_uji_klasifikasi': float(hasil_kls.set_index('model').loc[nama_kls, 'F1_uji']),
        'mae_uji_gelas_harian': float(hasil_hr.set_index('model').loc[nama_hr, 'MAE_uji']),
    }
    if simpan:
        simpan_hasil(akar, paket, metrik, per_jam, per_hari, ringkas, tabel, tabel_harian)
    if verbose:
        print(json.dumps(ringkas, indent=2, ensure_ascii=False))
    return {'paket': paket, 'metrik': metrik, 'per_jam': per_jam, 'per_hari': per_hari, 'ringkas': ringkas,
            'tabel': tabel, 'tabel_harian': tabel_harian, 'olah': h}


def _csv(df, path):
    d = df.copy()
    for c in d.columns:
        if pd.api.types.is_datetime64_any_dtype(d[c]):
            d[c] = d[c].dt.strftime('%Y-%m-%d')
    d.to_csv(path, index=False)


def simpan_hasil(akar, paket, metrik, per_jam, per_hari, ringkas, tabel=None, tabel_harian=None):
    mdir = os.path.join(akar, 'model')
    tim = os.path.join(akar, 'data_untuk_tim')
    os.makedirs(mdir, exist_ok=True)
    joblib.dump(paket, os.path.join(mdir, 'model_prediksi.joblib'))
    _csv(metrik.round(4), os.path.join(mdir, 'metrik_model.csv'))
    _csv(per_jam, os.path.join(mdir, 'prediksi_jam_7hari.csv'))
    _csv(per_hari, os.path.join(mdir, 'prediksi_harian_7hari.csv'))
    with open(os.path.join(mdir, 'prediksi.json'), 'w', encoding='utf-8') as f:
        json.dump(paket_json(per_jam, per_hari, ringkas), f, ensure_ascii=False, indent=2)
    if tabel is not None and os.path.isdir(tim):
        _csv(tabel, os.path.join(tim, 'dataset_jam_ramai_fitur.csv'))
        _csv(tabel_harian, os.path.join(tim, 'dataset_harian_fitur.csv'))
        _csv(per_jam, os.path.join(tim, 'prediksi_jam_7hari.csv'))
        _csv(per_hari, os.path.join(tim, 'prediksi_harian_7hari.csv'))


def paket_json(per_jam, per_hari, ringkas):
    """Format JSON yang langsung bisa dipakai frontend (satu objek per hari, berisi daftar jam)."""
    hari = []
    for _, r in per_hari.iterrows():
        jam = per_jam[(per_jam['tanggal'] == r['tanggal']) & (per_jam['basis'] == r['basis'])]
        hari.append({
            'basis': r['basis'], 'tanggal': r['tanggal'].strftime('%Y-%m-%d'), 'hari': r['hari'],
            'prediksi_gelas': float(r['prediksi_gelas']), 'prediksi_struk': float(r['prediksi_struk_harian']),
            'jam_puncak': int(r['jam_puncak']), 'jumlah_jam_ramai': int(r['jumlah_jam_ramai']),
            'bahan': {k: float(r[k]) for k in per_hari.columns if k.startswith('perkiraan_')},
            'per_jam': [{'jam': int(j['jam']), 'prediksi_struk': float(j['prediksi_struk']),
                         'peluang_ramai': float(j['peluang_ramai']), 'label': j['label']}
                        for _, j in jam.iterrows()],
        })
    return {'info': ringkas, 'prediksi': hari}


def muat_paket(akar):
    """Memuat model tersimpan; jika gagal (misalnya versi scikit-learn berbeda), latih ulang otomatis."""
    path = os.path.join(akar, 'model', 'model_prediksi.joblib')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            paket = joblib.load(path)
        if paket.get('versi_sklearn') == sklearn.__version__:
            return paket
    except Exception:  # noqa: BLE001
        pass
    # Model dibuat dengan versi scikit-learn lain atau file belum ada: latih ulang (sekitar 10 detik)
    return latih_semua(akar, simpan=True, verbose=False)['paket']


if __name__ == '__main__':
    latih_semua(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
