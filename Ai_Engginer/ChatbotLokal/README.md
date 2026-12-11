# Chatbot Lokal

Asisten admin lokal untuk UMKM. Model klasifikasi dilatih dari
`Ai_Engginer/Data_Train/translated_final1.csv` menggunakan TF-IDF kata+karakter
dan Linear SVC terkalibrasi. API tidak memanggil Gemini; pertanyaan produk dan
analitik dapat mengambil data kafe dari API Wadah Berkumpul.

## Menjalankan lokal

```powershell
cd Ai_Engginer\ChatbotLokal
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python train.py
Copy-Item .env.example .env
# Isi CAFE_ADMIN_ID dan CAFE_ADMIN_PIN di .env
uvicorn app.main:app --env-file .env --reload
```

Buka `http://localhost:8000` untuk UI tester atau `http://localhost:8000/docs`
untuk dokumentasi API.

## API

`POST /api/v1/chat`

```json
{"question":"Barangnya rusak, mau tukar"}
```

Untuk pertanyaan produk atau analitik, kirim `days` dan opsional `as_of`.
Rentang data dibatasi maksimal 180 hari (6 bulan):

```json
{
  "question": "Berapa transaksi selesai?",
  "days": 180,
  "as_of": "2026-12-11"
}
```

Pertanyaan harga atau stok yang tidak menyebut nama produk akan menampilkan
ringkasan seluruh menu dari API kafe. Pertanyaan tentang bahan, varian,
ukuran, promo, atau kebijakan akan diberi tahu bahwa detail tersebut belum
tersedia jika API kafe tidak mengirim field yang dibutuhkan.

Chatbot Lokal juga dapat menjawab pertanyaan analitik 5W+1H untuk penjualan,
omzet, keuntungan, kerugian, dan pengeluaran. Contoh:

```text
Berapa omzet bulan ini?
Berapa keuntungan bulan ini?
Berapa kerugian bulan ini?
Kapan omzet tertinggi bulan ini?
Siapa yang paling banyak menjual?
Di mana penjualan tertinggi?
Mengapa penjualan turun bulan ini?
Bagaimana penjualan bulan ini?
```

Jawaban dihitung dari tabel Neon `v_daily_summary`,
`v_transaction_totals`, dan `expenses`. Jika data pembanding atau lokasi belum
tersedia, chatbot akan menyatakan keterbatasan tersebut tanpa menebak.

## Menggunakan database Neon langsung

Chatbot Lokal dapat membaca menu dan transaksi langsung dari Neon. Isi
`DATABASE_URL` pada `.env` dengan connection string Neon:

```env
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
MAX_CONTEXT_DAYS=180
```

Jika `DATABASE_URL` diisi, chatbot memakai Neon langsung dan tidak membutuhkan
`CAFE_ADMIN_ID` atau `CAFE_ADMIN_PIN`. Jika `DATABASE_URL` kosong, chatbot
kembali memakai `CAFE_API_BASE_URL` sebagai sumber data.

Chatbot membaca semua 24 objek `public` Neon: 19 tabel dan 5 view.
Data statis dibaca seluruhnya. Data historis dibatasi rentang 180 hari.
Field kredensial, PIN, token, dan catatan sensitif tidak dikirim ke chatbot.

Jangan commit `.env` atau connection string Neon. Untuk Railway, tambahkan
`DATABASE_URL` sebagai environment variable pada service ChatbotLokal.
`requirements.txt` sudah memuat driver `psycopg[binary]`.

Respons memuat `answer`, `intent`, `confidence`, `alasan`, dan `rute`.
Intent yang tersedia adalah `tanya_produk`, `pemesanan`, `keluhan`, dan
`lainnya`. Klasifikasi dibuat fleksibel; jika ragu, intent `lainnya` tetap
disertai jawaban umum. `GET /health` dapat dipakai untuk health check.

File `.env` berisi `CHATBOT_LOCAL_API_KEY`, kredensial admin kafe, dan
`MAX_CONTEXT_DAYS=180`. Jika key diatur, kirim header
`X-API-Key` dari UI tester atau request API. File `.env` tidak diikutkan Git;
gunakan `.env.example` sebagai template untuk environment lain.

## Deploy Railway

1. Buat service baru dari repository ini.
2. Atur **Root Directory** ke `/Ai_Engginer/ChatbotLokal`.
3. Railway memakai `Dockerfile` dan `railway.json`.
4. Opsional: tambahkan variable `CHATBOT_LOCAL_API_KEY`.
5. Generate domain dan uji `/health`.

Model hasil training disimpan di `models/local_intent_pipeline.joblib`.
Training memetakan 27 intent dataset ke empat intent UMKM, melakukan split
hold-out 80/20, dan mencetak accuracy serta macro-F1.
Contoh pelatihan tambahan berisi variasi percakapan Indonesia untuk produk,
pesanan, keluhan, dan pesan umum agar model lebih tahan terhadap bahasa
sehari-hari serta frasa campuran.

Untuk memperbarui model, ubah dataset atau parameter training di `train.py`,
jalankan `python train.py`, lalu commit ulang berkas model.
