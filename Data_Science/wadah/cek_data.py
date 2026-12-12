"""Pemeriksaan ketepatan data dan hasil analisis sebelum dipakai di solusi akhir.

Jalankan dari folder utama proyek:
    python -m wadah.cek_data

Hasil: tabel di layar + data_untuk_tim/laporan_cek_data.csv. Kode keluar 1 bila ada pemeriksaan yang gagal,
sehingga bisa dipakai sebagai pengecekan otomatis sebelum data dikirim ke tim lain.
"""
import os
import sys

import numpy as np
import pandas as pd

from . import fitur as F
from .olah_data import proses_data, kualitas_data

TOTAL_OMZET_POS = 23637737      # angka resmi workbook POS (README_Gabungan)


class Pemeriksa:
    def __init__(self):
        self.baris = []

    def cek(self, kelompok, nama, kondisi, detail=''):
        self.baris.append({'kelompok': kelompok, 'pemeriksaan': nama, 'lolos': bool(kondisi), 'detail': detail})

    def tabel(self):
        return pd.DataFrame(self.baris)


def _sama(a, b, kunci):
    """Membandingkan dua DataFrame tanpa memperhatikan urutan baris dan tipe angka."""
    a = a.copy()
    b = b.copy()
    for d in (a, b):
        for k in ('tanggal', 'tanggal_struk'):
            if k in d:
                d[k] = pd.to_datetime(d[k]).dt.strftime('%Y-%m-%d')
    a = a[b.columns].sort_values(kunci).reset_index(drop=True)
    b = b.sort_values(kunci).reset_index(drop=True)
    beda = 0
    for c in b.columns:
        x, y = a[c], b[c]
        xn = pd.to_numeric(x, errors='coerce').astype(float)
        yn = pd.to_numeric(y, errors='coerce').astype(float)
        ok = (x.astype(str) == y.astype(str)) | ((xn - yn).abs() < 1e-6) | (x.isna() & y.isna())
        beda += int((~ok).sum())
    return beda == 0 and len(a) == len(b), f'{len(a)} vs {len(b)} baris, {beda} sel berbeda'


def jalankan(akar):
    p = Pemeriksa()
    data = os.path.join(akar, 'data')
    dash = os.path.join(akar, 'dashboard')
    tim = os.path.join(akar, 'data_untuk_tim')
    h = proses_data([os.path.join(data, 'dataset_wadah_berkumpul.xlsx')], data)
    item, struk = h['item'], h['struk']

    # 1. Pipeline modul = hasil notebook (data yang sama dipakai dashboard, model, dan API)
    k = 'Konsistensi pipeline'
    for nama, kunci, kolom_kunci in [('main_data.csv', 'item', ['no_struk', 'id_menu', 'jenis']),
                                     ('struk_data.csv', 'struk', ['no_struk'])]:
        ok, det = _sama(h[kunci], pd.read_csv(os.path.join(dash, nama)), kolom_kunci)
        p.cek(k, f'wadah/olah_data.py menghasilkan dashboard/{nama} yang sama', ok, det)
    ok, det = _sama(h['menu'], pd.read_csv(os.path.join(dash, 'menu_hpp.csv')), ['id_menu'])
    p.cek(k, 'HPP dan margin menu sama dengan dashboard/menu_hpp.csv', ok, det)
    dj = pd.read_csv(os.path.join(tim, 'dataset_jam_ramai.csv'))
    ok, det = _sama(h['dataset_jam'], dj.drop(columns='split'), ['tanggal', 'jam'])
    p.cek(k, 'Grid jam sama dengan data_untuk_tim/dataset_jam_ramai.csv', ok, det)

    # 2. Validitas isi data
    k = 'Validitas data'
    p.cek(k, 'Nomor struk unik', struk['no_struk'].is_unique, f"{struk['no_struk'].duplicated().sum()} duplikat")
    p.cek(k, 'Tidak ada nilai kosong di kolom penting',
          item[['no_struk', 'tanggal', 'jam', 'id_menu', 'qty', 'omzet_bersih_rp']].notna().all().all())
    p.cek(k, 'Qty positif dan omzet tidak negatif pada penjualan',
          bool((item['qty'] > 0).all() and (item.loc[item['jenis'] == 'Penjualan', 'omzet_bersih_rp'] >= 0).all()))
    p.cek(k, 'Pengembalian bernilai negatif',
          bool((item.loc[item['jenis'] == 'Pengembalian', 'omzet_bersih_rp'] <= 0).all()))
    p.cek(k, 'Jam di rentang 0-23', bool(item['jam'].between(0, 23).all()))
    p.cek(k, 'Metode bayar hanya Tunai/QRIS', set(struk['metode_bayar']) <= {'Tunai', 'QRIS'},
          str(sorted(set(struk['metode_bayar']))))
    p.cek(k, 'Shift konsisten dengan jam (Pagi 09.00-17.59, Sore 18.00-01.59)',
          bool((np.where(item['jam'].between(9, 17), 'Pagi', 'Sore') == item['shift']).all()))
    omzet_struk = item.groupby('no_struk')['omzet_bersih_rp'].sum()
    p.cek(k, 'Total item per struk = nominal struk', bool((omzet_struk.reindex(struk['no_struk']).values
                                                           == struk['nominal_bersih_rp'].values).all()))
    minuman = item['kategori_label'].isin(['Kopi', 'Non-kopi'])
    p.cek(k, 'Gelas = qty bersih untuk minuman, 0 untuk lainnya',
          bool((item.loc[minuman, 'cup'] == item.loc[minuman, 'qty_bersih']).all() and (item.loc[~minuman, 'cup'] == 0).all()))
    m = h['menu'].dropna(subset=['hpp_rp'])
    p.cek(k, 'Margin = (harga - HPP) / harga', bool(np.allclose(m['margin_pct'], (m['harga_jual_rp'] - m['hpp_rp'])
                                                              / m['harga_jual_rp'] * 100, atol=0.01)))
    p.cek(k, f'Omzet bersih = angka resmi POS Rp{TOTAL_OMZET_POS:,}'.replace(',', '.'),
          int(item['omzet_bersih_rp'].sum()) == TOTAL_OMZET_POS, f"Rp{int(item['omzet_bersih_rp'].sum()):,}".replace(',', '.'))

    # 3. Konsistensi antar file untuk tim lain
    k = 'Konsistensi antar file'
    ok, det = _sama(pd.read_csv(os.path.join(tim, 'transaksi_item_bersih.csv')),
                    pd.read_csv(os.path.join(dash, 'main_data.csv')), ['no_struk', 'id_menu', 'jenis'])
    p.cek(k, 'transaksi_item_bersih.csv = dashboard/main_data.csv', ok, det)
    rh = pd.read_csv(os.path.join(tim, 'ringkasan_harian.csv'))
    p.cek(k, 'ringkasan_harian.csv: total omzet = total item', int(rh['omzet_bersih_rp'].sum()) == TOTAL_OMZET_POS)
    p.cek(k, 'ringkasan_harian.csv: 71 hari operasional (31 Agu-9 Nov) dan 60 hari beroperasi',
          len(rh) == 71 and int(rh['beroperasi'].sum()) == 60, f"{len(rh)} tanggal, {int(rh['beroperasi'].sum())} beroperasi")
    # Rekonsiliasi dengan rekap POS memakai tanggal di struk (kalender), bukan hari operasional
    pos = pd.read_excel(os.path.join(data, 'dataset_wadah_berkumpul.xlsx'), sheet_name='Harian_Bersih')
    kal = item.groupby('tanggal_struk')['omzet_bersih_rp'].sum()
    pos = pos.set_index(pd.to_datetime(pos['tanggal']))['omzet_total_rp']
    beda = int((kal.reindex(pos.index, fill_value=0) != pos).sum())
    p.cek(k, 'Omzet per tanggal struk = rekap harian POS (Harian_Bersih)', beda == 0, f'{beda} tanggal berbeda')
    p.cek(k, 'Hari operasional hanya menggeser transaksi 00.01-05.59 ke malam sebelumnya',
          bool(((pd.to_datetime(struk['tanggal_struk']) - pd.to_datetime(struk['tanggal'])).dt.days
                == ((struk['jam'] < 6) & (struk['jam_tidak_pasti'] == 0)).astype(int)).all()))
    imp = os.path.join(tim, 'impor_database')
    tr = pd.read_csv(os.path.join(imp, 'transactions.csv'))
    ti = pd.read_csv(os.path.join(imp, 'transaction_items.csv'))
    pb = pd.read_csv(os.path.join(imp, 'playbox_rentals.csv'))
    selesai = tr.loc[tr['status'] == 'SELESAI', 'code']
    total_db = int((ti[ti['transaction_code'].isin(selesai)].eval('qty * unit_price')).sum()
                   + pb.loc[pb['status'] == 'SELESAI', 'amount'].sum())
    p.cek(k, 'Impor database: SELESAI + PlayBox + selisih harga khusus Rp15.000 = omzet',
          total_db + 15000 == TOTAL_OMZET_POS, f"Rp{total_db:,}".replace(',', '.'))
    p.cek(k, 'Impor database: setiap item punya transaksi induk', bool(ti['transaction_code'].isin(tr['code']).all()))
    rp = pd.read_csv(os.path.join(tim, 'rekomendasi_promo.csv'))
    q, mg = rp['qty'].median(), rp['margin_pct'].median()
    harus = np.select([(rp['qty'] >= q) & (rp['margin_pct'] >= mg), (rp['qty'] < q) & (rp['margin_pct'] >= mg),
                       rp['qty'] >= q], ['Andalan', 'Kandidat', 'Laris'], 'Perlu')
    p.cek(k, 'rekomendasi_promo.csv: kuadran sesuai batas median',
          bool(all(a.startswith(b) for a, b in zip(rp['kuadran'], harus))))
    hc = pd.read_csv(os.path.join(tim, 'hasil_cek_angka.csv'))
    p.cek(k, 'hasil_cek_angka.csv dari notebook: semua indikator cocok', bool(hc['cocok'].all()),
          f"{int(hc['cocok'].sum())} dari {len(hc)} cocok")

    # 4. Data model: pembagian dan kebocoran
    k = 'Data model'
    tabel = F.buat_fitur_jam(h['dataset_jam'])
    bocor = F.cek_kebocoran(h['dataset_jam'], tabel, n_sampel=8)
    p.cek(k, 'Fitur hanya memakai data sebelum tanggal yang diprediksi (8 tanggal diuji ulang)',
          bool(bocor['lolos'].all()), f"selisih maksimum {bocor['selisih_maks'].max():.1e}")
    latih, uji = tabel[tabel['split'] == 'train'], tabel[tabel['split'] == 'test']
    p.cek(k, 'Semua tanggal latih lebih awal dari tanggal uji', latih['tanggal'].max() < uji['tanggal'].min(),
          f"latih s.d. {latih['tanggal'].max():%d %b}, uji mulai {uji['tanggal'].min():%d %b}")
    p.cek(k, 'Tidak ada tanggal yang muncul di latih dan uji sekaligus',
          len(set(latih['tanggal']) & set(uji['tanggal'])) == 0)
    f_tim = os.path.join(tim, 'dataset_jam_ramai_fitur.csv')
    if os.path.exists(f_tim):
        ok, det = _sama(tabel, pd.read_csv(f_tim), ['tanggal', 'jam'])
        p.cek(k, 'dataset_jam_ramai_fitur.csv sama dengan hasil hitung ulang', ok, det)
    pred = os.path.join(akar, 'model', 'prediksi_jam_7hari.csv')
    if os.path.exists(pred):
        pj = pd.read_csv(pred)
        p.cek(k, 'Prediksi: 7 hari x 17 jam x 2 skenario, tanpa nilai negatif',
              len(pj) == 7 * 17 * 2 and bool((pj['prediksi_struk'] >= 0).all())
              and bool(pj['peluang_ramai'].between(0, 1).all()), f'{len(pj)} baris')

    # 5. Ringkasan kualitas pencatatan (bukan lolos/gagal, tetapi dicatat sebagai temuan)
    for indikator, nilai in kualitas_data(item, struk).items():
        p.cek('Catatan kualitas pencatatan', indikator, True, str(nilai))
    return p.tabel()


def main():
    akar = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    hasil = jalankan(akar)
    pd.set_option('display.width', 200)
    pd.set_option('display.max_colwidth', 90)
    print(hasil.to_string(index=False))
    hasil.to_csv(os.path.join(akar, 'data_untuk_tim', 'laporan_cek_data.csv'), index=False)
    gagal = hasil[~hasil['lolos']]
    uji = hasil[hasil['kelompok'] != 'Catatan kualitas pencatatan']
    print(f"\n{int(uji['lolos'].sum())} dari {len(uji)} pemeriksaan lolos "
          f"(ditambah {len(hasil) - len(uji)} catatan kualitas pencatatan).")
    if len(gagal):
        print('GAGAL:', '; '.join(gagal['pemeriksaan']))
        sys.exit(1)


if __name__ == '__main__':
    main()
