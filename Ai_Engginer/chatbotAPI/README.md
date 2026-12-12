# ChatbotAPI - Asisten Admin

Service terpisah untuk membantu admin UMKM menggunakan Google Gemini.
Service menjawab pertanyaan admin sekaligus mengklasifikasikan intent,
confidence, alasan, dan rute. Klasifikasi dibuat fleksibel agar jawaban tetap
diberikan meskipun intent tidak pasti.

## Menjalankan lokal

```powershell
cd chatbotAPI
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Isi CHATBOT_API_KEY dan GEMINI_API_KEY di .env
uvicorn app.main:app --reload
```

Dokumentasi API tersedia di `http://localhost:8000/docs`.
Halaman sederhana untuk menguji asisten admin tersedia di `http://localhost:8000`.
Masukkan `CHATBOT_API_KEY` pada **Pengaturan API**; nilainya hanya digunakan
selama tab terbuka dan tidak disimpan oleh halaman.

## Endpoint

`POST /api/v1/chat` memerlukan header `X-API-Key`. `question` wajib diisi.
`days` opsional, bawaan `180`, dan hanya dapat bernilai 1–180 hari.
Rentang data selalu berakhir pada hari ini atau `as_of` jika diberikan.
Respons memuat jawaban dan metadata klasifikasi. `source` menunjukkan apakah
jawaban berasal dari Gemini atau fallback:

```json
{
  "answer": "Catat masalah, nomor pesanan, dan bukti, lalu teruskan ke pemilik usaha.",
  "intent": "keluhan",
  "confidence": 0.96,
  "alasan": "Ada komplain barang rusak.",
  "rute": "pemilik_usaha",
  "source": "gemini"
}
```

Chatbot dapat menjawab analitik sederhana dari data periode yang diminta,
misalnya jumlah transaksi pada bulan tertentu atau menu paling banyak terjual.
Ringkasan bulanan hanya dibangun dari transaksi dengan status `SELESAI`; detail
pelanggan dan identitas transaksi tidak dikirim ke Gemini.

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/v1/chat `
  -Headers @{ "X-API-Key" = "kunci-lokal-anda" } `
  -ContentType "application/json" `
  -Body '{"question":"Menu apa yang paling banyak terjual?","days":180}'
```

Gemini menggunakan JSON schema dan memvalidasi pemetaan rute.
Jika ragu, Gemini dapat memilih `lainnya` tetapi tetap memberikan jawaban.
Jika Gemini gagal, API tetap memberikan jawaban fallback dan menyertakan
`warning` yang menjelaskan kondisi tersebut.
Kunci Gemini dan chatbot hanya disimpan di environment server.
`MAX_CONTEXT_DAYS=180` dapat diatur di environment untuk membatasi rentang
maksimum data yang diproses.

`BUSINESS_NAME` mengatur nama bisnis yang ditampilkan pada system instruction
Gemini. Riwayat percakapan dapat dikirim sebagai `history` (maksimal 10 giliran)
agar pertanyaan lanjutan tetap memahami rujukan.

Jawaban deterministik untuk menu, harga, ranking, omzet, dan transaksi dihitung
lokal dan tidak memanggil Gemini. `LOCAL_ANSWER_CACHE_TTL` mengatur masa cache
jawaban lokal dalam detik (bawaan 300). Context yang masih dikirim ke Gemini
dibatasi pada periode dan maksimal 15 menu relevan.

## Menggunakan database Neon langsung

Chatbot API dapat membaca menu dan transaksi langsung dari Neon. Isi
`DATABASE_URL` pada `.env` atau environment Railway:

```env
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
MAX_CONTEXT_DAYS=180
```

Jika `DATABASE_URL` diisi, Chatbot API menggunakan Neon langsung dan tidak
membutuhkan `CAFE_ADMIN_ID` atau `CAFE_ADMIN_PIN`. Jika kosong, Chatbot API
memakai `CAFE_API_BASE_URL` sebagai fallback.

Chatbot API mengirim konteks dari semua 24 objek `public` Neon: 19 tabel dan
5 view. Data statis dibaca seluruhnya, sedangkan data historis dibatasi
rentang 180 hari. Nama staf, PIN, token, catatan sensitif, dan field kredensial
diredaksi sebelum dikirim ke Gemini.

Jangan commit `.env` atau connection string Neon. `requirements.txt` sudah
memuat driver `psycopg[binary]`.

Karena konteks seluruh tabel dapat berukuran besar, pertahankan
`HTTP_TIMEOUT=60` untuk layanan Gemini. Untuk rentang 180 hari, proses
pengambilan data Neon dan pembuatan konteks dapat membutuhkan waktu lebih lama.

## Test

```powershell
python -m pytest -q
```

Test mencakup retrieval menu ready, fuzzy match typo, produk tidak ditemukan,
riwayat percakapan, fallback Gemini, retry, dan kompatibilitas respons API.

Contoh uji manual:

- `menu apa saja yang ready dijual` -> daftar menu dengan stok/availability aktif.
- `harga dari kopi nakal berapa` -> harga Kopi Nakal dari data.
- `harga kopi nakl` -> tetap menemukan Kopi Nakal lewat fuzzy match.
- `harga kopi tidak ada` -> tidak menemukan + saran produk terdekat.

## Deploy

Folder ini memiliki Dockerfile dan konfigurasi `railway.json` sendiri.
Untuk deploy Railway:

1. Buat service baru dari repository ini.
2. Atur **Root Directory** ke `/Ai_Engginer/chatbotAPI`.
3. Isi `CAFE_API_BASE_URL`, `CAFE_ADMIN_ID`, `CAFE_ADMIN_PIN`,
   `CHATBOT_API_KEY`, dan `GEMINI_API_KEY` di environment service.
4. Pertahankan `MAX_CONTEXT_DAYS=180` agar rentang data maksimum tetap 6 bulan.
5. Railway memakai `Dockerfile` dan health check `/health`.
