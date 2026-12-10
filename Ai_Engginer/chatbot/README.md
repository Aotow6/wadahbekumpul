# Chatbot Data Kafe

Service chatbot terpisah yang menjawab pertanyaan menggunakan data menu dan
ringkasan transaksi dari API kafe, dengan Google Gemini sebagai model bahasa.
Service ini membaca data lewat API kafe yang terhubung ke database; tidak
mengakses database secara langsung.

## Menjalankan lokal

```powershell
cd chatbot
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Isi CAFE_ADMIN_ID, CAFE_ADMIN_PIN, CHATBOT_API_KEY, dan GEMINI_API_KEY di .env
uvicorn app.main:app --reload
```

Dokumentasi API tersedia di `http://localhost:8000/docs`.
Halaman sederhana untuk menguji chat tersedia di `http://localhost:8000`.
Masukkan `CHATBOT_API_KEY` pada **Pengaturan API**; nilainya hanya digunakan
selama tab terbuka dan tidak disimpan oleh halaman.

## Endpoint

`POST /api/v1/chat` memerlukan header `X-API-Key`. `question` wajib diisi; `days`
opsional (1-90, bawaan 7) menentukan rentang transaksi yang dipakai.
Web tester menyediakan pilihan 7, 30, 60, dan 90 hari. Batas maksimum dapat
diturunkan melalui `MAX_CONTEXT_DAYS` (bawaan 90). Request paralel ke API kafe
dibatasi oleh `CAFE_CONCURRENCY` (bawaan 8).

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/v1/chat `
  -Headers @{ "X-API-Key" = "kunci-lokal-anda" } `
  -ContentType "application/json" `
  -Body '{"question":"Menu apa yang paling banyak terjual?","days":7}'
```

Konteks Gemini hanya berisi nama/kategori/harga menu, jumlah transaksi selesai,
serta jumlah item terjual. Rincian identitas pelanggan dan detail pembayaran
tidak dikirim. Gemini diarahkan untuk tidak menebak ketika konteks tidak cukup.
Kunci API cafe dan Gemini hanya disimpan di environment server. Halaman tester
mengirim kunci chatbot ke API service yang sama; jangan taruh kunci di kode
frontend atau commit file `.env`.

## Deploy

Folder ini memiliki Dockerfile sendiri. Service `cafe-chatbot-api` didaftarkan
bersama service lain di `../render.yaml`. Isi kredensial API kafe dan
`GEMINI_API_KEY` di environment service; Render membuat `CHATBOT_API_KEY`.
