# API Rekomendasi Promo - Wadah Berkumpul

Menarik data dari API kafe, mencari menu yang **paling sedikit terjual**, lalu
merekomendasikan diskon **Rp2.000-3.000** atau **10-20%**.

## Cara kerja singkat
1. Login admin otomatis ke API kafe (token di-refresh sendiri bila kedaluwarsa).
2. Ambil `GET /menus` dan transaksi `SELESAI` selama N hari terakhir (WITA).
3. Hitung penjualan per menu, urutkan dari yang paling lambat.
4. Besar diskon mengikuti seberapa lambat menu dibanding median (makin lambat, makin besar).
   - `auto`: harga <= Rp25.000 -> nominal (2.000-3.000), di atasnya -> persen (10-20%)
   - harga promo dibulatkan ke Rp500
5. Pengaman: margin setelah diskon >= 30% (butuh HPP), diskon <= 30% harga.
   Menu tanpa ruang diskon dilewati dan diganti menu berikutnya.

Detail algoritma ada di docstring `app/recommender.py`.

## Menjalankan lokal
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # isi CAFE_ADMIN_ID, CAFE_ADMIN_PIN, PROMO_API_KEY
uvicorn app.main:app --reload
pytest                      # jalankan tes
```
Dashboard interaktif: http://localhost:8000\
Dokumentasi API: http://localhost:8000/docs

Dashboard memungkinkan pengujian rekomendasi dan peringkat penjualan, termasuk
rentang hari, sumber data, mode diskon, dan kategori yang dikecualikan. Jika
`PROMO_API_KEY` diaktifkan, masukkan nilainya pada dashboard; kunci hanya
disimpan selama tab browser terbuka.

## Endpoint
| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | Cek server (tanpa API key) |
| GET | `/api/v1/promos/recommendations` | Rekomendasi promo |
| GET | `/api/v1/promos/sales-ranking` | Peringkat penjualan semua menu |

Header: `X-API-Key: <PROMO_API_KEY>`

Parameter query:
- `days` (14, 60, atau 180; bawaan 14) - rentang hari terakhir
- `as_of` (YYYY-MM-DD, opsional; bawaan hari ini) - tanggal akhir periode
- `source` (`summary` atau `detail`; bawaan `summary`)
- `top_n` (1-20, bawaan 5) - jumlah menu
- `mode` - `auto` (bawaan) | `nominal` | `percent`
- `source` - `detail` (akurat, bawaan) | `summary` (cepat, perkiraan)
- `exclude_categories` - kategori yang dikecualikan, pisahkan koma

```bash
curl -H "X-API-Key: $KEY" "http://localhost:8000/api/v1/promos/recommendations?days=14&as_of=2026-11-09&source=summary&top_n=5"
```

Contoh periode (rentang inklusif, respons melaporkan `period.start`, `period.end`, dan `period.days`):

| Pilihan | Contoh request | Contoh `period` response |
|---|---|---|
| 14 hari | `?days=14&as_of=2026-11-09&source=summary` | `{"start":"2026-10-27","end":"2026-11-09","days":14}` |
| 2 bulan (60 hari) | `?days=60&as_of=2026-11-09&source=summary` | `{"start":"2026-09-11","end":"2026-11-09","days":60}` |
| 6 bulan (180 hari) | `?days=180&as_of=2026-11-09&source=summary` | `{"start":"2026-05-14","end":"2026-11-09","days":180}` |

Contoh bentuk respons penuh: `{"status":"success","data":{"period":{"start":"2026-10-27","end":"2026-11-09","days":14},"source":"summary","recommendations":[],"skipped":[],"warnings":["Tidak ada data pada periode ini (14 hari); penjualan nol tidak dapat disimpulkan."]}}`.

## Deploy (Docker)
```bash
docker build -t promo-api .
docker run -p 8000:8000 --env-file .env promo-api
```
Render Free untuk service ini dan Busy Hours dikonfigurasi bersama di
[`../render.yaml`](../render.yaml). Hubungkan private repository yang berisi kedua
folder aplikasi dan isi kredensial cafe di environment variables Render. Render
membuat `PROMO_API_KEY` terpisah untuk tiap service; kirim API key promo dari backend
melalui header `X-API-Key`, bukan dari browser.

## Catatan performa
API kafe tidak punya endpoint "penjualan per menu", jadi mode `detail` memanggil
detail tiap transaksi (paralel, maks 8 sekaligus, dan di-cache). Panggilan pertama
untuk 14 hari bisa lambat bila transaksinya banyak; panggilan berikutnya cepat.
Solusi jangka panjang: tambahkan endpoint `GET /reports/menu-sales` di backend kafe.
