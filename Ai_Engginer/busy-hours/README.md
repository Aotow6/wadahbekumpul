# API Prediksi Jam Ramai - Wadah Berkumpul

Memprediksi jam-jam ramai kafe untuk suatu hari berdasarkan pola **hari yang sama
pada minggu-minggu lalu** (mis. Sabtu depan diprediksi dari 8 Sabtu terakhir).

## Sumber data
Memakai `GET /dashboard/hourly?date=YYYY-MM-DD` dari API kafe (khusus admin):
jumlah transaksi, penjualan, dan gelas per jam (0-23, WITA), 1 request per hari.
Hasilnya di-cache untuk hari yang sudah lewat. Sumber cadangan: `source=transactions`
(mengelompokkan sendiri `GET /transactions` per jam dari `occurred_at`).
Hanya transaksi `SELESAI`; yang `BATAL` tidak dihitung.

## Cara kerja model
Rata-rata musiman berbobot (detail di docstring `app/forecast.py`):
1. Ambil K hari yang sama (bawaan 8 minggu), hari ini tidak ikut karena belum lengkap.
2. **Bobot kebaruan**: bobot separuh tiap 4 minggu, jadi minggu lalu paling berpengaruh.
3. Hari tanpa transaksi (libur/tutup/data kosong) dibuang dari histori.
4. **Jam buka** dipelajari otomatis dari data (atau dipaksa lewat `OPEN_HOUR`/`CLOSE_HOUR`).
5. Per jam: pencilan dipangkas (Hampel/MAD), lalu rata-rata dan simpangan berbobot
   -> perkiraan + rentang wajar.
6. Perataan ringan antar-jam bertetangga untuk meredam derau data yang jarang.
7. **Level** relatif terhadap rata-rata jam buka hari itu: `sepi` (<0,6x), `normal`,
   `ramai` (>=1,2x), `sangat_ramai` (>=1,6x). Jam ramai berurutan digabung jadi `busy_windows`.

### Insight opsional dengan Gemini
Prediksi angka tetap dihitung oleh model statistik lokal. Jika `ai=true` dipilih,
Gemini membuat penjelasan dengan memeriksa hari libur nasional, hari raya, dan cuti
bersama resmi Indonesia melalui Google Search grounding. Referensi yang ditemukan
ditampilkan bersama insight. Gemini tidak mengubah angka chart; faktor libur disajikan
sebagai konteks kualitatif, bukan estimasi numerik yang terverifikasi. Data transaksi
mentah tidak dikirim.

1. Buat API key di [Google AI Studio](https://aistudio.google.com/apikey).
2. Atur `GEMINI_API_KEY` di `.env` server. Opsional: ubah `GEMINI_MODEL`
   (bawaan `gemini-3.5-flash-lite`; nama model dinormalisasi ke format API).
3. Centang **Insight dengan Gemini** di dashboard, atau tambahkan `ai=true` ke endpoint.

Simpan key hanya di server; jangan masukkan ke browser atau commit ke repository.
Fitur ini opt-in dan memakai Google Search grounding, sehingga dapat memakai kuota/
biaya Google. Jika key belum diatur atau Gemini gagal, API mengembalikan pesan error
yang jelas.

### Akurasi (uji mundur otomatis)
Tiap minggu lampau diprediksi memakai minggu-minggu sebelumnya, lalu dibandingkan dengan
kenyataan. Hasilnya ada di field `accuracy`:
- `wape`: galat relatif model (makin kecil makin baik)
- `baseline_wape`: galat bila hanya menyalin hari yang sama minggu lalu
- `peak_hit_rate`: seberapa sering jam puncak tertebak (toleransi +-1 jam)

Catatan jujur: bila transaksi per jam hanya 0-5, ada keacakan alami yang tidak bisa
diprediksi siapa pun, jadi `wape` 30-50% itu wajar. Yang lebih penting adalah model
lebih baik dari baseline dan `peak_hit_rate` tinggi. Pada data sintetis di tes:
wape 0,39 vs baseline 0,42, puncak tertebak 5 dari 5.

## Endpoint
| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | Cek server (tanpa API key) |
| GET | `/api/v1/forecast/busy-hours` | Prediksi satu hari |
| GET | `/api/v1/forecast/week` | Prediksi beberapa hari berurutan |

Header: `X-API-Key: <PROMO_API_KEY>`

Parameter query:
- `date` / `start` - tanggal (YYYY-MM-DD, WITA), bawaan hari ini, maksimal 30 hari ke depan
- `days` (hanya `/week`, 1-30, bawaan 7)
- `weeks` (1-26, bawaan 8) - berapa minggu ke belakang
- `metric` - `transactions` (bawaan) | `cups` | `sales`
- `source` - `hourly` (bawaan) | `transactions`
- `smooth` - `true` (bawaan) | `false`
- `ai` - `true` untuk meminta insight opsional dari Gemini (bawaan `false`)

```bash
curl -H "X-API-Key: $KEY" "http://localhost:8000/api/v1/forecast/busy-hours?date=2026-12-12"
```

Contoh potongan respons:
```json
{"status":"success","data":{
  "target_date":"2026-12-12","weekday":"Sabtu","metric":"transactions",
  "peak":{"hour":20,"label":"20:00-21:00","expected":12.3,"top_hours":[20,19,21]},
  "busy_windows":[{"start_hour":18,"end_hour":22,"label":"18:00-22:00","level":"sangat_ramai","avg_expected":11.0}],
  "hours":[{"hour":19,"label":"19:00-20:00","level":"sangat_ramai",
            "expected":{"transactions":12.1,"cups":24.3,"sales":485678},
            "range_low":9.1,"range_high":15.2,"load_index":1.92}],
  "data_quality":{"weeks_requested":8,"weeks_used":8,"confidence":"tinggi"},
  "accuracy":{"folds":5,"wape":0.386,"baseline_wape":0.416,"peak_hit_rate":1.0}}}
```
Respons error: `{"status":"fail"|"error","message":"..."}` (400 input salah, 401 API key,
422 histori belum cukup, 502/503 masalah API kafe atau Gemini).

## Menjalankan lokal
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # isi CAFE_ADMIN_ID, CAFE_ADMIN_PIN, PROMO_API_KEY
uvicorn app.main:app --reload
pytest
```
Dashboard memakai tanggal hari ini berdasarkan WITA (Asia/Makassar), dengan rentang
prediksi maksimal 30 hari. Warna chart makin gelap untuk level keramaian yang lebih
tinggi. Dashboard interaktif: http://localhost:8000
Dokumentasi API: http://localhost:8000/docs

Dashboard dapat dipakai untuk menguji prediksi satu hari atau beberapa hari,
mengatur metrik, jumlah minggu histori, sumber data, dan perataan jam. Hasil
prediksi ditampilkan dalam grafik, sementara payload dan respons API tersedia
di bagian **Respons API mentah**.

## Deploy (Docker)
```bash
docker build -t busy-hours-api .
docker run -p 8000:8000 --env-file .env busy-hours-api
```

### Deploy gratis bersama API promo di Render
Blueprint di [render.yaml](../../render.yaml) menyiapkan dua Docker Web Service paket
Free di Singapore: `busy-hours-api` dan `promo-recommender-api`. Buat private
GitHub repository dari root workspace agar folder `Ai_Engginer` dan Blueprint
tersedia bersama. `.gitignore` root mengecualikan `.env`, virtualenv, cache, dan ZIP.

Di Render, buat Blueprint dari repository dan isi `CAFE_ADMIN_ID` serta
`CAFE_ADMIN_PIN` untuk tiap service; isi `GEMINI_API_KEY` untuk service Busy Hours.
Render membuat `PROMO_API_KEY` secara terpisah untuk masing-masing service. Simpan
kunci tersebut ke secret store backend pemanggil API, jangan ke frontend.

Setelah deploy, gunakan URL yang Render berikan:
- Busy Hours: `https://<service-busy-hours>.onrender.com/api/v1/forecast/busy-hours`
- Rekomendasi promo: `https://<service-promo>.onrender.com/api/v1/promos/recommendations`

Kedua API memerlukan header `X-API-Key` dengan kunci service masing-masing.
Render Free menidurkan service setelah 15 menit tanpa request; request pertama
sesudah tidur dapat memerlukan sekitar satu menit untuk bangun. Batas 750 jam
instance berlaku per workspace dan dipakai bersama kedua service. Paket gratis
cocok untuk testing/hobi, bukan production dengan SLA. Lihat
[batasan Render Free](https://render.com/docs/free).

## Keterbatasan
- Model hanya melihat pola mingguan. Event khusus (libur nasional, promo, hujan deras)
  tidak diketahui model; hari libur yang tutup terdeteksi otomatis, tetapi libur yang
  tetap buka tidak.
- Histori pendek (< 3 minggu) diberi `confidence: rendah`.
- Kolom `data_status` di database tidak terlihat lewat API, jadi bila ada data non-asli
  (mis. data contoh) di tabel `transactions`, itu ikut terhitung.
