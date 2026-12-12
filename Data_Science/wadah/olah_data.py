"""Pipeline pengolahan data struk POS Wadah Berkumpul.

Isinya sama dengan bagian Cleaning Data di notebook.ipynb, tetapi dibuat sebagai fungsi agar bisa
dipakai ulang oleh dashboard (fitur unggah data baru), skrip model, dan API.

Contoh pemakaian:
    from wadah.olah_data import proses_data
    hasil = proses_data(['data/dataset_wadah_berkumpul.xlsx'], data_dir='data')
    hasil['item']   # sama dengan dashboard/main_data.csv
    hasil['struk']  # sama dengan dashboard/struk_data.csv
"""
import io
import os
import re

import numpy as np
import pandas as pd

URUTAN_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
URUTAN_JAM = list(range(9, 24)) + [0, 1]          # 09.00 sampai 01.59 (lewat tengah malam)
URUTAN_KATEGORI = ['Kopi', 'Non-kopi', 'Camilan', 'PlayBox', 'Lainnya']
PETA_KATEGORI = {'coffe': 'Kopi', 'non coffe': 'Non-kopi', 'makanan': 'Camilan',
                 'ps': 'PlayBox', 'no category': 'Lainnya'}
KOLOM_WAJIB = ['No. Struk', 'Terminal', 'Tanggal', 'Waktu', 'Metode', 'Jenis', 'Nominal Kotor', 'Rincian Menu']
POLA_ITEM = re.compile(r'^(\d+)x\s+(.+?)(?:\s*\(@?Rp([\d\.]+)\))?$')
BATAS_STRUK_BESAR = 500000
JAM_TUTUP_MAKS = 6   # transaksi 00.01-05.59 = bagian dari malam sebelumnya (kedai kadang buka lewat 24.00)

KOLOM_ITEM = ['no_struk', 'tanggal', 'hari', 'waktu', 'jam', 'shift', 'kasir', 'metode_bayar', 'jenis', 'id_menu',
              'nama_menu', 'kategori_label', 'qty', 'qty_bersih', 'cup', 'harga_satuan_rp', 'omzet_bersih_rp',
              'hpp_rp', 'hpp_status', 'hpp_total_rp', 'laba_kotor_rp', 'jam_tidak_pasti',
              'flag_harga_disesuaikan', 'flag_struk_besar', 'tanggal_struk']
KOLOM_STRUK = ['no_struk', 'kasir', 'tanggal', 'hari', 'waktu', 'metode_bayar', 'jenis', 'nominal_kotor_rp',
               'keterangan', 'rincian_menu', 'kategori_struk', 'jumlah_item', 'jam', 'nominal_bersih_rp',
               'jam_tidak_pasti', 'shift', 'flag_struk_besar', 'tanggal_struk']


class DataTidakValid(ValueError):
    """Dilempar bila file yang diunggah tidak sesuai format Data Struk."""


# ---------------------------------------------------------------------------
# 1. Membaca file
# ---------------------------------------------------------------------------
def _nama(sumber):
    return getattr(sumber, 'name', None) or str(sumber)


def _baca_bytes(sumber):
    """Menerima path (str) atau objek file (misalnya hasil st.file_uploader)."""
    if isinstance(sumber, (str, os.PathLike)):
        with open(sumber, 'rb') as f:
            return f.read()
    if hasattr(sumber, 'getvalue'):
        return sumber.getvalue()
    return sumber.read()


def baca_data_struk(sumber):
    """Membaca tabel Data Struk dari workbook .xlsx atau .csv (format sama dengan sheet 'Data Struk').

    Baris judul dicari otomatis karena posisinya bisa berbeda antar versi workbook.
    """
    nama = _nama(sumber).lower()
    isi = _baca_bytes(sumber)
    if nama.endswith('.csv'):
        mentah = pd.read_csv(io.BytesIO(isi), header=None, dtype=str)
    else:
        try:
            buku = pd.ExcelFile(io.BytesIO(isi))
        except Exception as e:  # noqa: BLE001
            raise DataTidakValid(f'{_nama(sumber)} tidak bisa dibuka sebagai Excel/CSV ({e}).') from e
        sheet = 'Data Struk' if 'Data Struk' in buku.sheet_names else buku.sheet_names[0]
        mentah = pd.read_excel(buku, sheet_name=sheet, header=None)
    cocok = mentah.astype(str).apply(lambda r: r.str.strip().eq('No. Struk').any(), axis=1)
    if not cocok.any():
        raise DataTidakValid(f'{_nama(sumber)}: kolom "No. Struk" tidak ditemukan. '
                             'Pakai format data/template_unggah_struk.xlsx.')
    baris = int(np.flatnonzero(cocok.values)[0])
    df = mentah.iloc[baris + 1:].copy()
    df.columns = [str(c).strip() for c in mentah.iloc[baris]]
    kurang = [k for k in KOLOM_WAJIB if k not in df.columns]
    if kurang:
        raise DataTidakValid(f'{_nama(sumber)}: kolom wajib tidak ada: {", ".join(kurang)}.')
    # Buang baris kosong dan baris TOTAL (tanpa tanggal / tanpa nomor struk)
    df = df[df['No. Struk'].notna() & df['Tanggal'].notna()]
    df = df[~df['No. Struk'].astype(str).str.strip().isin(['', 'nan', 'TOTAL'])]
    return df.reset_index(drop=True)


def baca_master_menu(sumber):
    """Master menu dari sheet Master_Menu_Bersih (workbook POS)."""
    isi = _baca_bytes(sumber)
    buku = pd.ExcelFile(io.BytesIO(isi))
    if 'Master_Menu_Bersih' not in buku.sheet_names:
        return None
    return pd.read_excel(buku, sheet_name='Master_Menu_Bersih')


# ---------------------------------------------------------------------------
# 2. Merapikan struk
# ---------------------------------------------------------------------------
def _ke_tanggal(s):
    t = pd.to_datetime(s, errors='coerce', dayfirst=False)
    if t.isna().any():   # coba format Indonesia 09/11/2026
        t2 = pd.to_datetime(s, errors='coerce', dayfirst=True)
        t = t.fillna(t2)
    return t.dt.normalize()


def _ke_waktu(s):
    """'21:01', '21:01:00', time(21,1), atau 0.877 (pecahan hari dari Excel) -> '21:01'."""
    def satu(v):
        if pd.isna(v):
            return None
        if hasattr(v, 'hour'):
            return f'{v.hour:02d}:{v.minute:02d}'
        try:
            f = float(v)
            if 0 <= f < 1:
                menit = int(round(f * 24 * 60))
                return f'{menit // 60:02d}:{menit % 60:02d}'
        except (TypeError, ValueError):
            pass
        m = re.match(r'^\s*(\d{1,2})[:\.](\d{2})', str(v))
        return f'{int(m.group(1)):02d}:{m.group(2)}' if m else None
    return s.map(satu)


def _ke_angka(s):
    return pd.to_numeric(s.astype(str).str.replace(r'[^\d\-]', '', regex=True), errors='coerce')


def rapikan_struk(df):
    """Data Struk mentah -> tabel struk bersih (1 baris = 1 struk)."""
    struk = pd.DataFrame({
        'no_struk': df['No. Struk'].astype(str).str.strip(),
        'kasir': df['Terminal'].astype(str).str.strip(),
        'tanggal': _ke_tanggal(df['Tanggal']),
        'waktu': _ke_waktu(df['Waktu']),
        'metode_bayar': df['Metode'].astype(str).str.strip().replace({'Kartu': 'QRIS', 'kartu': 'QRIS',
                                                                       'qris': 'QRIS', 'tunai': 'Tunai'}),
        'jenis': df['Jenis'].astype(str).str.strip(),
        'nominal_kotor_rp': _ke_angka(df['Nominal Kotor']).abs(),
        'keterangan': df['Keterangan'] if 'Keterangan' in df else np.nan,
        'rincian_menu': df['Rincian Menu'].astype(str).str.strip(),
        'kategori_struk': df['Kategori Menu'] if 'Kategori Menu' in df else np.nan,
        'jumlah_item': _ke_angka(df['Jumlah Item']) if 'Jumlah Item' in df else np.nan,
    })
    masalah = []
    if struk['tanggal'].isna().any():
        masalah.append(f"{struk['tanggal'].isna().sum()} struk tanggalnya tidak terbaca")
    if struk['waktu'].isna().any():
        masalah.append(f"{struk['waktu'].isna().sum()} struk jamnya tidak terbaca")
    if struk['nominal_kotor_rp'].isna().any():
        masalah.append(f"{struk['nominal_kotor_rp'].isna().sum()} struk nominalnya tidak terbaca")
    jenis_asing = set(struk['jenis']) - {'Penjualan', 'Pengembalian'}
    if jenis_asing:
        masalah.append(f'kolom Jenis hanya boleh Penjualan/Pengembalian (ditemukan: {sorted(jenis_asing)})')
    if masalah:
        raise DataTidakValid('Data Struk tidak valid: ' + '; '.join(masalah) + '.')

    struk['nominal_kotor_rp'] = struk['nominal_kotor_rp'].astype(int)
    struk['jam'] = struk['waktu'].str[:2].astype(int)
    struk['nominal_bersih_rp'] = np.where(struk['jenis'] == 'Pengembalian', -1, 1) * struk['nominal_kotor_rp']
    struk['jam_tidak_pasti'] = (struk['waktu'] == '00:00').astype(int)   # diduga jam bawaan sistem
    # Shift: Pagi = transaksi 09.00-17.59 (kedai buka 10.00), Sore = 18.00-tutup termasuk 00.00-01.59
    struk['shift'] = np.where(struk['jam'].between(9, 17), 'Pagi', 'Sore')
    struk['flag_struk_besar'] = (struk['nominal_kotor_rp'] > BATAS_STRUK_BESAR).astype(int)
    struk['waktu_transaksi'] = pd.to_datetime(struk['tanggal'].dt.strftime('%Y-%m-%d') + ' ' + struk['waktu'])
    # Hari operasional: transaksi 00.01-05.59 masuk ke malam sebelumnya (struk Minggu 00.30 = Sabtu malam).
    # tanggal_struk = tanggal asli POS (untuk rekonsiliasi kas), tanggal = tanggal operasional (untuk analisis).
    # Struk berjam tepat 00:00 tidak digeser karena jam sebenarnya tidak diketahui.
    struk['tanggal_struk'] = struk['tanggal']
    lewat = (struk['jam'] < JAM_TUTUP_MAKS) & (struk['jam_tidak_pasti'] == 0)
    struk['tanggal'] = struk['tanggal_struk'] - pd.to_timedelta(lewat.astype(int), unit='D')
    struk['hari'] = struk['tanggal'].dt.dayofweek.map(dict(enumerate(URUTAN_HARI)))
    return struk.sort_values(['waktu_transaksi', 'no_struk']).reset_index(drop=True)


# ---------------------------------------------------------------------------
# 3. Menu, HPP, dan pecahan item
# ---------------------------------------------------------------------------
def siapkan_menu(menu_df, bahan_df, resep_df):
    """Master menu + HPP dari resep x harga bahan (sama dengan notebook)."""
    menu = menu_df[['id_menu', 'nama_menu', 'kategori', 'harga_jual_rp']].copy()
    if 'X001' not in set(menu['id_menu']):
        menu = pd.concat([menu, pd.DataFrame([{'id_menu': 'X001', 'nama_menu': 'Item Lainnya',
                                              'kategori': 'no category', 'harga_jual_rp': 5000}])],
                         ignore_index=True)
    menu['kategori_label'] = menu['kategori'].map(PETA_KATEGORI).fillna('Lainnya')
    menu['is_cup'] = menu['kategori_label'].isin(['Kopi', 'Non-kopi'])
    # Harga jual = harga di POS (semua minuman Rp15.000, Americano Rp12.000)
    menu['harga_pos_rp'] = menu['harga_jual_rp']

    bahan = bahan_df.copy()
    bahan['harga_per_satuan_rp'] = bahan['harga_beli_rp'] / bahan['isi_kemasan']
    resep_all = resep_df.merge(bahan[['id_bahan', 'nama_bahan', 'satuan', 'harga_per_satuan_rp']],
                               on='id_bahan', how='left')
    if resep_all['nama_bahan'].isna().any():
        hilang = sorted(resep_all.loc[resep_all['nama_bahan'].isna(), 'id_bahan'].unique())
        raise DataTidakValid(f'resep.csv memakai id_bahan yang tidak ada di bahan_baku.csv: {hilang}')
    resep_all = resep_all.rename(columns={'takaran': 'takaran_per_porsi', 'satuan': 'satuan_pakai'})
    resep_all['biaya_rp'] = resep_all['takaran_per_porsi'] * resep_all['harga_per_satuan_rp']
    resep = resep_all[resep_all['jenis_pemilik'] == 'menu'].rename(columns={'pemilik': 'id_menu'})

    hpp = resep.groupby('id_menu')['biaya_rp'].sum().rename('hpp_rp').round().reset_index()
    menu = menu.merge(hpp, on='id_menu', how='left')
    menu.loc[menu['kategori_label'] == 'PlayBox', 'hpp_rp'] = 0
    menu['hpp_status'] = np.where(menu['hpp_rp'].notna(), 'LENGKAP', 'TIDAK_LENGKAP')
    menu['laba_per_porsi_rp'] = menu['harga_jual_rp'] - menu['hpp_rp']
    menu['margin_pct'] = menu['laba_per_porsi_rp'] / menu['harga_jual_rp'] * 100
    resep_out = resep[['id_menu', 'id_bahan', 'nama_bahan', 'satuan_pakai', 'takaran_per_porsi',
                       'harga_per_satuan_rp', 'biaya_rp']].round(3)
    return menu, resep_out


def pecah_item(struk, menu):
    """Rincian Menu -> 1 baris = 1 menu dalam 1 struk. Mengembalikan (item, peringatan)."""
    peringatan = []
    baris = []
    for _, r in struk.iterrows():
        for bagian in str(r['rincian_menu']).split(','):
            bagian = bagian.strip()
            if not bagian:
                continue
            m = POLA_ITEM.match(bagian)
            if not m:
                raise DataTidakValid(f'Struk {r["no_struk"]}: rincian "{bagian}" tidak sesuai format '
                                     '"2x Nama Menu" atau "1x Nama Menu (@Rp7.950)".')
            nama = m.group(2).strip().replace(' (No Category)', '')
            harga_khusus = int(m.group(3).replace('.', '')) if m.group(3) else None
            baris.append({'no_struk': r['no_struk'], 'qty': int(m.group(1)), 'nama_menu': nama,
                          'harga_khusus': harga_khusus})
    item = pd.DataFrame(baris)

    # Nama menu yang belum ada di master: tetap dihitung omzetnya, masuk kategori Lainnya, HPP TIDAK_LENGKAP
    baru = sorted(set(item['nama_menu']) - set(menu['nama_menu']))
    if baru:
        peringatan.append('Menu belum ada di master (masuk kategori Lainnya, HPP belum lengkap): ' + ', '.join(baru))
        tambah = pd.DataFrame({'id_menu': [f'X{900 + i}' for i in range(len(baru))], 'nama_menu': baru,
                               'kategori': 'no category', 'harga_jual_rp': 0,
                               'kategori_label': 'Lainnya',
                               'is_cup': False, 'harga_pos_rp': 0, 'hpp_rp': np.nan, 'hpp_status': 'TIDAK_LENGKAP',
                               'laba_per_porsi_rp': np.nan, 'margin_pct': np.nan})
        menu = pd.concat([menu, tambah], ignore_index=True)

    item = item.merge(menu[['id_menu', 'nama_menu', 'kategori_label', 'harga_pos_rp']], on='nama_menu', how='left')
    item['harga_satuan_rp'] = item['harga_khusus'].fillna(item['harga_pos_rp']).astype(int)
    item['subtotal_daftar_rp'] = item['qty'] * item['harga_satuan_rp']

    # Subtotal per struk dicocokkan dengan nominal struk; selisih dialokasikan proporsional
    item = item.merge(struk[['no_struk', 'nominal_kotor_rp']], on='no_struk')
    total = item.groupby('no_struk')['subtotal_daftar_rp'].transform('sum')
    beda = item.groupby('no_struk').agg(sub=('subtotal_daftar_rp', 'sum'), nom=('nominal_kotor_rp', 'first'))
    beda = beda[beda['sub'] != beda['nom']]
    nilai = np.where(total > 0, item['subtotal_daftar_rp'] * item['nominal_kotor_rp'] / total.replace(0, 1),
                     item['nominal_kotor_rp'] / item.groupby('no_struk')['qty'].transform('count'))
    item['subtotal_kotor_rp'] = np.round(nilai).astype(int)
    # Sisa pembulatan ditaruh di item bernilai terbesar -> total per struk sama persis dengan POS
    sisa = item['nominal_kotor_rp'] - item.groupby('no_struk')['subtotal_kotor_rp'].transform('sum')
    idx_maks = item.groupby('no_struk')['subtotal_daftar_rp'].idxmax()
    item.loc[idx_maks.values, 'subtotal_kotor_rp'] += sisa.loc[idx_maks.values].values
    item['flag_harga_disesuaikan'] = item['no_struk'].isin(beda.index).astype(int)
    return item.drop(columns=['nominal_kotor_rp']), menu, peringatan


def gabung_transaksi(item, struk, menu):
    kolom = ['no_struk', 'kasir', 'shift', 'tanggal', 'tanggal_struk', 'hari', 'waktu', 'jam', 'metode_bayar', 'jenis',
             'jam_tidak_pasti', 'flag_struk_besar']
    t = item.merge(struk[kolom], on='no_struk')
    tanda = np.where(t['jenis'] == 'Pengembalian', -1, 1)
    t['qty_bersih'] = t['qty'] * tanda
    t['omzet_bersih_rp'] = t['subtotal_kotor_rp'] * tanda
    t = t.merge(menu[['id_menu', 'hpp_rp', 'hpp_status', 'is_cup']], on='id_menu')
    t['hpp_total_rp'] = t['qty_bersih'] * t['hpp_rp']
    t['laba_kotor_rp'] = t['omzet_bersih_rp'] - t['hpp_total_rp']
    t['cup'] = t['qty_bersih'] * t['is_cup'].astype(int)
    return t


# ---------------------------------------------------------------------------
# 4. Tabel turunan
# ---------------------------------------------------------------------------
def buat_harian(item, struk, mulai=None, akhir=None):
    """Tabel harian lengkap (hari tanpa transaksi tetap ada dengan nilai 0)."""
    mulai = pd.Timestamp(mulai) if mulai is not None else struk['tanggal'].min()
    akhir = pd.Timestamp(akhir) if akhir is not None else struk['tanggal'].max()
    kal = pd.DataFrame({'tanggal': pd.date_range(mulai, akhir)})
    agg = (item.groupby('tanggal').agg(omzet_bersih_rp=('omzet_bersih_rp', 'sum'), qty_item=('qty_bersih', 'sum'),
                                       laba_kotor_rp=('laba_kotor_rp', 'sum'), gelas=('cup', 'sum'))
           .join(struk[struk['jenis'] == 'Penjualan'].groupby('tanggal').size().rename('jumlah_struk')))
    h = kal.merge(agg.reset_index(), on='tanggal', how='left').fillna(0)
    for k in ['omzet_bersih_rp', 'qty_item', 'laba_kotor_rp', 'jumlah_struk', 'gelas']:
        h[k] = h[k].round().astype(int)
    h['hari'] = h['tanggal'].dt.dayofweek.map(dict(enumerate(URUTAN_HARI)))
    h['beroperasi'] = (h['jumlah_struk'] > 0).astype(int)
    return h


def buat_dataset_jam(struk, harian):
    """Grid hari beroperasi x 17 jam operasional; jam tanpa transaksi = 0 (sama dengan notebook)."""
    op = harian.loc[harian['beroperasi'] == 1, 'tanggal']
    grid = pd.MultiIndex.from_product([op, URUTAN_JAM], names=['tanggal', 'jam']).to_frame(index=False)
    jual = struk[(struk['jenis'] == 'Penjualan') & (struk['jam_tidak_pasti'] == 0)]
    agg = (jual.groupby(['tanggal', 'jam']).agg(jumlah_struk=('no_struk', 'count'),
                                                 omzet_rp=('nominal_kotor_rp', 'sum'),
                                                 qty_item=('jumlah_item', 'sum')).reset_index())
    d = grid.merge(agg, on=['tanggal', 'jam'], how='left').fillna(0)
    d[['jumlah_struk', 'omzet_rp', 'qty_item']] = d[['jumlah_struk', 'omzet_rp', 'qty_item']].astype(int)
    d['hari'] = d['tanggal'].dt.dayofweek.map(dict(enumerate(URUTAN_HARI)))
    d['dow'] = d['tanggal'].dt.dayofweek
    d['is_weekend'] = (d['dow'] >= 5).astype(int)
    return d


# ---------------------------------------------------------------------------
# 5. Fungsi utama
# ---------------------------------------------------------------------------
def proses_data(sumber_struk, data_dir, bahan_df=None, resep_df=None, master_menu=None):
    """Memproses satu atau beberapa file Data Struk menjadi tabel siap pakai.

    sumber_struk : path atau objek file (.xlsx/.csv), atau list keduanya. Struk dengan nomor sama
                   diambil dari file yang paling akhir (agar unggahan ulang tidak dihitung ganda).
    data_dir     : folder `data` proyek (untuk master menu, bahan_baku.csv, resep.csv bawaan).
    bahan_df, resep_df : opsional, versi terbaru bahan_baku.csv / resep.csv (misalnya harga bahan naik).

    Mengembalikan dict: item, struk, menu, resep_bahan, harian, dataset_jam, peringatan.
    """
    if not isinstance(sumber_struk, (list, tuple)):
        sumber_struk = [sumber_struk]
    bagian = []
    for s in sumber_struk:
        df = baca_data_struk(s)
        bagian.append(df)
        if master_menu is None and not _nama(s).lower().endswith('.csv'):
            master_menu = baca_master_menu(s)
    mentah = pd.concat(bagian, ignore_index=True)
    mentah['No. Struk'] = mentah['No. Struk'].astype(str).str.strip()
    dobel = mentah['No. Struk'].duplicated(keep='last').sum()
    mentah = mentah.drop_duplicates('No. Struk', keep='last')

    if master_menu is None:
        master_menu = pd.read_excel(os.path.join(data_dir, 'dataset_wadah_berkumpul.xlsx'),
                                    sheet_name='Master_Menu_Bersih')
    bahan_df = bahan_df if bahan_df is not None else pd.read_csv(os.path.join(data_dir, 'bahan_baku.csv'))
    resep_df = resep_df if resep_df is not None else pd.read_csv(os.path.join(data_dir, 'resep.csv'))

    struk = rapikan_struk(mentah)
    menu, resep_out = siapkan_menu(master_menu, bahan_df, resep_df)
    item, menu, peringatan = pecah_item(struk, menu)
    transaksi = gabung_transaksi(item, struk, menu)
    if dobel:
        peringatan.insert(0, f'{dobel} struk muncul lebih dari sekali; yang dipakai versi file terakhir.')
    if struk['jumlah_item'].notna().all():
        qty_rincian = transaksi.groupby('no_struk')['qty'].sum().reindex(struk['no_struk']).values
        beda_qty = int((qty_rincian != struk['jumlah_item'].values).sum())
        if beda_qty:
            peringatan.append(f'{beda_qty} struk punya jumlah item berbeda dengan kolom Jumlah Item.')
    qty_struk = pd.Series(transaksi.groupby('no_struk')['qty'].sum().reindex(struk['no_struk']).values,
                          index=struk.index)
    struk['jumlah_item'] = struk['jumlah_item'].fillna(qty_struk).astype(int)

    harian = buat_harian(transaksi, struk)
    dataset_jam = buat_dataset_jam(struk, harian)

    item_out = transaksi[KOLOM_ITEM].sort_values(['tanggal', 'waktu', 'no_struk']).reset_index(drop=True)
    struk_out = struk[KOLOM_STRUK].reset_index(drop=True)
    menu_out = menu[['id_menu', 'nama_menu', 'kategori_label', 'is_cup', 'harga_jual_rp', 'hpp_rp',
                     'hpp_status',
                     'laba_per_porsi_rp', 'margin_pct']].round(2)
    return {'item': item_out, 'struk': struk_out, 'menu': menu_out, 'resep_bahan': resep_out,
            'harian': harian, 'dataset_jam': dataset_jam, 'peringatan': peringatan}


def kualitas_data(item, struk):
    """Indikator kualitas pencatatan kasir (dipakai tab Kualitas Data di dashboard dan cek_data)."""
    s = struk.copy()
    s['tanggal'] = pd.to_datetime(s['tanggal'])
    jual = s[s['jenis'] == 'Penjualan']
    kalender = pd.date_range(s['tanggal'].min(), s['tanggal'].max())
    tanpa = kalender.difference(jual['tanggal'].unique())
    per_hari = jual.groupby('tanggal').agg(item=('jumlah_item', 'sum'), struk=('no_struk', 'count'))
    gabungan = per_hari[per_hari['item'] / per_hari['struk'] > 3]
    return {
        'Periode data (hari operasional)': f"{s['tanggal'].min():%d-%m-%Y} s.d. {s['tanggal'].max():%d-%m-%Y} ({len(kalender)} hari)",
        'Hari tanpa transaksi': len(tanpa),
        'Hari pesanan digabung (> 3 item/struk)': len(gabungan),
        'Struk berjam tepat 00:00 (jam diragukan)': int(s['jam_tidak_pasti'].sum()),
        'Struk pengembalian dana': int((s['jenis'] == 'Pengembalian').sum()),
        'Struk sangat besar (> Rp500.000)': int(s['flag_struk_besar'].sum()),
        'Item tanpa HPP lengkap': int((item['hpp_status'] != 'LENGKAP').sum()),
    }


def simpan_untuk_dashboard(hasil, folder):
    """Menulis 4 CSV yang dibaca dashboard (format sama dengan keluaran notebook)."""
    os.makedirs(folder, exist_ok=True)
    for nama, kunci in [('main_data.csv', 'item'), ('struk_data.csv', 'struk'),
                        ('menu_hpp.csv', 'menu'), ('resep_bahan.csv', 'resep_bahan')]:
        d = hasil[kunci].copy()
        for k in ('tanggal', 'tanggal_struk'):
            if k in d:
                d[k] = pd.to_datetime(d[k]).dt.strftime('%Y-%m-%d')
        d.to_csv(os.path.join(folder, nama), index=False)


if __name__ == '__main__':
    # Menjalankan ulang pipeline dari folder utama proyek:  python -m wadah.olah_data
    akar = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    h = proses_data([os.path.join(akar, 'data', 'dataset_wadah_berkumpul.xlsx')], os.path.join(akar, 'data'))
    print(f"{len(h['struk'])} struk, {len(h['item'])} baris item, omzet Rp{h['item']['omzet_bersih_rp'].sum():,}")
    for p in h['peringatan']:
        print('Peringatan:', p)
