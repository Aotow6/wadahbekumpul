# API dan Integrasi ke Aplikasi Web

Panduan untuk tim **Full-stack** agar dashboard dan hasil prediksi Data Science bisa dipakai di aplikasi web Wadah Berkumpul.

## Integrasi repository Wadah Berkumpul

Folder ini disiapkan sebagai service terpisah dari AI Engineering. Jalankan dari
root repository:

```
cd Data_Science
pip install -r requirements.txt
uvicorn api_ds.main:app --reload --port 8001
```

Sebelum menjalankan server lokal, atur `DATA_SCIENCE_API_KEY` di environment
(PowerShell: `$env:DATA_SCIENCE_API_KEY = "kunci-lokal"`).

Untuk deployment, gunakan `Data_Science` sebagai **Root Directory** agar Dockerfile
service memakai model, data, dan package `wadah` yang disertakan di folder ini.
Backend aplikasi web mengakses `POST /prediksi/mingguan` melalui variabel
`DATA_SCIENCE_API_URL` dan mengirim header `X-API-Key`. Backend mengirim agregat
transaksi database (tanggal, jam, jumlah struk, gelas, item, dan omzet); API
menggabungkannya dengan CSV historis tanpa menghitung ulang tanggal yang sudah
dicakup database. CSV dipakai sebagai riwayat tepercaya sampai
`AKHIR_PENCATATAN_RAPI`, lalu database menjadi sumber utama sejak tanggal
cakupannya. Untuk pemakaian manual, `GET /prediksi/mingguan` tetap memakai CSV.
Konfigurasikan `DATA_SCIENCE_API_KEY` pada API Data Science dan backend dengan
nilai yang sama. `GET /health` dapat dipakai untuk memeriksa service tanpa API key.

> **Kalau tim Full-stack sudah punya API sendiri:** folder `api_ds` ini **tidak wajib dipakai** dan tidak akan bentrok. Service ini membaca CSV historis dan menerima agregat transaksi melalui API dari backend; service tidak terhubung langsung ke database dan tidak mengubah file data. Service tidak berjalan tanpa `uvicorn` dan memakai port 8001 agar tidak bentrok dengan API lain di port 8000. Tim Full-stack juga bisa menyalin logika di `api_ds/main.py` ke API mereka sendiri.

Ada tiga cara integrasi. Pilih yang paling sesuai dengan arsitektur aplikasi:

| Cara | Cocok untuk | Butuh server Python? |
|---|---|---|
| A. **API FastAPI** (`api_ds/main.py`) | Data dan prediksi selalu terbaru, bisa diminta per tanggal | Ya |
| B. **File statis** (`model/prediksi.json`, CSV) | Frontend sederhana, cukup diperbarui mingguan | Tidak |
| C. **Menanamkan dashboard Streamlit** (iframe) | Halaman "Laporan" untuk owner tanpa membangun grafik sendiri | Ya (Streamlit) |

---

## A. Menjalankan API

Dari folder `Data_Science`:

```
pip install -r requirements.txt
```

Atur `DATA_SCIENCE_API_KEY` pada environment, lalu jalankan:

```
uvicorn api_ds.main:app --reload --port 8001
```

- Dokumentasi interaktif: `http://localhost:8001/docs` (setiap endpoint bisa dicoba dengan tombol **Try it out**).
- API membaca data dari `dashboard/*.csv` dan model dari `model/model_prediksi.joblib`. Bila model dibuat dengan versi scikit-learn lain, API otomatis melatih ulang model (sekitar 10 detik) saat pertama dipanggil.
- Endpoint data memerlukan header `X-API-Key`; `/health` tetap dapat dipanggil tanpa key.
- CORS sudah dibuka untuk semua origin (`allow_origins=['*']`) agar mudah dipakai saat pengembangan. Backend aplikasi web yang meneruskan request; jangan kirim API key ke frontend.

### Daftar endpoint (semua `GET`)

| Endpoint | Parameter | Isi |
|---|---|---|
| `/` | – | Info API, rentang data |
| `/kesehatan` | – | Status API dan nama model yang dipakai |
| `/ringkasan` | `mulai`, `akhir` (YYYY-MM-DD, opsional) | Omzet, struk, gelas, laba kotor, margin, jam tersibuk, 3 menu terlaris, porsi omzet per shift |
| `/harian` | `mulai`, `akhir` (opsional) | Omzet, item, laba, gelas, dan struk per hari operasional (transaksi 00.00–05.59 masuk malam sebelumnya), termasuk hari tanpa transaksi |
| `/menu` | `kategori` (opsional) | Harga jual, HPP, laba per porsi, margin per menu |
| `/promo` | `diskon` (default 10) | Kuadran menu (Andalan/Kandidat promo/Laris margin tipis/Perlu evaluasi), margin setelah diskon, kenaikan penjualan untuk impas |
| `/pola-jam` | – | Rata-rata struk per jam untuk hari kerja dan akhir pekan |
| `/prediksi/jam` | `tanggal` (wajib, maks. 30 hari setelah data terakhir), `basis` | Prediksi struk per jam, peluang ramai, label Ramai/Sedang/Sepi, perkiraan gelas dan bahan hari itu |
| `/prediksi/mingguan` | GET: `basis`, `hari` (default 7); POST: agregat riwayat database di body, `hari` | Prediksi mulai besok (atau hari setelah data terakhir, bila lebih baru) + daftar jam yang diprediksi ramai |

`basis` bernilai `pencatatan_normal` (default, pola saat satu pesanan = satu struk) atau `terkini` (pola sampai data terakhir, ikut terpengaruh pesanan yang digabung sejak 9 Oktober).

### Contoh respons `/prediksi/jam?tanggal=2026-11-14`

```json
{
  "basis": "pencatatan_normal",
  "tanggal": "2026-11-14",
  "hari": "Sabtu",
  "prediksi_gelas": 39.1,
  "prediksi_struk_harian": 21.1,
  "jam_puncak": 23,
  "jumlah_jam_ramai": 3,
  "perkiraan_biji_kopi_gram": 547.0,
  "perkiraan_susu_uht_ml": 3688.0,
  "perkiraan_krimer_bubuk_gram": 553.0,
  "per_jam": [
    {"jam": 23, "prediksi_struk": 3.7, "peluang_ramai": 0.848, "ramai": 1, "peringkat_hari_ini": 1, "label": "Ramai"}
  ]
}
```

(`per_jam` berisi 17 jam, dari 09 sampai 01; contoh di atas dipotong.)

### Contoh pemanggilan dari frontend (JavaScript)

```javascript
const API = 'http://localhost:8001';

// Kartu ringkasan bulan Oktober
const ringkasan = await fetch(`${API}/ringkasan?mulai=2026-10-01&akhir=2026-10-31`).then(r => r.json());
console.log(ringkasan.omzet_bersih_rp, ringkasan.jam_tersibuk);

// Jadwal staf: jam ramai minggu depan
const minggu = await fetch(`${API}/prediksi/mingguan?basis=pencatatan_normal`).then(r => r.json());
minggu.jam_ramai.forEach(j => console.log(`${j.hari} ${j.tanggal} pukul ${j.jam}.00 -> siapkan staf tambahan`));

// Rencana belanja: total gelas 7 hari
console.log(`Perkiraan gelas 7 hari: ${minggu.total_gelas}`);
```

### Contoh dari backend lain (Python / Node)

```python
import requests
promo = requests.get('http://localhost:8001/promo', params={'diskon': 10}).json()
kandidat = [m['nama_menu'] for m in promo['menu'] if m['kuadran'] == 'Kandidat promo' and not m['tepat_di_batas_median']]
```

---

## B. Memakai file statis tanpa server Python

- `model/prediksi.json`: prediksi 7 hari untuk kedua skenario. Isinya sama dengan `/prediksi/jam` (satu objek per hari berisi daftar `per_jam`), dengan perkiraan bahan dikelompokkan di kunci `bahan`. Bagian `info` memuat nama model, tanggal data terakhir, dan metrik uji.
- `data_untuk_tim/prediksi_jam_7hari.csv` dan `prediksi_harian_7hari.csv`: isi yang sama dalam bentuk tabel.
- File ini dibuat ulang setiap kali `notebook_model.ipynb` atau `python -m wadah.model` dijalankan. Backend cukup menyalinnya ke folder publik atau mengimpornya ke database setiap minggu.

```javascript
const data = await fetch('/static/prediksi.json').then(r => r.json());
const hariIni = data.prediksi.filter(p => p.basis === 'pencatatan_normal')[0];
```

---

## C. Menanamkan dashboard Streamlit ke aplikasi web

1. **Deploy dashboard** ke [Streamlit Community Cloud](https://streamlit.io/cloud) (gratis):
   - Unggah folder proyek ke repositori GitHub (pastikan `requirements.txt` ada di folder utama).
   - Di Streamlit Cloud pilih **New app**, pilih repositori, isi *Main file path* dengan `dashboard/dashboard.py`, lalu **Deploy**.
   - Catatan: data yang disimpan lewat tombol **Simpan permanen** di server cloud bisa hilang saat aplikasi dimulai ulang. Untuk pembaruan permanen, unggah file CSV terbaru ke repositori.
2. **Tanamkan dengan iframe** di halaman aplikasi web. Tambahkan `?embed=true` agar menu Streamlit disembunyikan:

```html
<iframe
  src="https://NAMA-APLIKASI.streamlit.app/?embed=true"
  style="width:100%; height:1200px; border:none;"
  title="Dashboard Wadah Berkumpul">
</iframe>
```

3. Untuk pengembangan lokal, ganti `src` dengan `http://localhost:8501/?embed=true` setelah menjalankan `streamlit run dashboard/dashboard.py`.

---

## Memperbarui data dan model

1. Unggah struk baru di dashboard (sidebar **Unggah data baru**), lalu klik **Simpan permanen sebagai data bawaan dashboard**. Langkah ini memperbarui `dashboard/*.csv` dan melatih ulang model.
2. Atau jalankan dari terminal: `notebook.ipynb` (data bersih) → `python -m wadah.model` (model dan prediksi) → `python -m wadah.cek_data` (pemeriksaan).
3. Mulai ulang API (`Ctrl + C` lalu jalankan lagi `uvicorn ...`) agar API membaca data terbaru.
