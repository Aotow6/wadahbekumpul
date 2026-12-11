# Prompt Deploy Railway - 5 Fitur AI Engineer

Prompt berikut siap ditempel ke Copilot, ChatGPT, atau agent deployment.

```text
Tolong deploy kelima fitur AI Engineer dari repository GitHub
https://github.com/Asahwb25/wadahbekumpul ke Railway sebagai lima service
terpisah.

Repository/branch:
- Repository: https://github.com/Asahwb25/wadahbekumpul
- Branch: feature/all-project-updates
- Gunakan satu Railway project, tetapi buat lima service berbeda.

Aturan penting:
1. Jangan membaca, menampilkan, atau menempelkan nilai secret dari file .env.
2. Jangan commit atau mengirim secret ke GitHub.
3. Untuk nilai secret, minta user mengisi variabel Railway melalui dashboard
   atau gunakan Railway secret variables tanpa mencetak nilainya.
4. Setiap service harus memakai Dockerfile miliknya.
5. Jangan memakai root directory repository utama untuk semua service.
6. Set health check ke /health untuk semua service.
7. Setelah deploy, buat domain publik untuk setiap service dan uji /health.
8. Jangan mengubah kode aplikasi jika deployment hanya membutuhkan
   konfigurasi environment.
9. Jika ada error build/runtime, jelaskan error dan lakukan perbaikan
   konfigurasi yang paling kecil.

Service 1 - Chatbot Lokal
- Nama service: chatbot-local
- Root Directory: /Ai_Engginer/ChatbotLokal
- Builder: Dockerfile
- Health check: /health
- Environment variables:
  - DATABASE_URL=<connection string Neon>
  - CHATBOT_LOCAL_API_KEY=<secret API key>
  - MAX_CONTEXT_DAYS=180
  - TIMEZONE=Asia/Makassar
- CAFE_API_BASE_URL, CAFE_ADMIN_ID, dan CAFE_ADMIN_PIN boleh dikosongkan
  bila DATABASE_URL sudah diisi. Jika DATABASE_URL kosong, isi ketiganya
  sebagai fallback API kafe.
- Uji:
  GET /health
  POST /api/v1/chat dengan header X-API-Key dan body:
  {"question":"Berapa omzet bulan ini?","days":180}

Service 2 - Chatbot API
- Nama service: chatbot-api
- Root Directory: /Ai_Engginer/chatbotAPI
- Builder: Dockerfile
- Health check: /health
- Environment variables:
  - DATABASE_URL=<connection string Neon>
  - CHATBOT_API_KEY=<secret API key>
  - GEMINI_API_KEY=<secret Gemini API key>
  - GEMINI_MODEL=gemini-3.5-flash-lite
  - MAX_CONTEXT_DAYS=180
  - HTTP_TIMEOUT=60
- CAFE_API_BASE_URL, CAFE_ADMIN_ID, dan CAFE_ADMIN_PIN boleh dikosongkan
  bila DATABASE_URL sudah diisi. Jika DATABASE_URL kosong, isi ketiganya
  sebagai fallback API kafe.
- Uji:
  GET /health
  POST /api/v1/chat dengan header X-API-Key dan body:
  {"question":"Berapa omzet bulan ini?","days":180}

Service 3 - Busy Hours
- Nama service: busy-hours-api
- Root Directory: /Ai_Engginer/busy-hours
- Builder: Dockerfile
- Health check: /health
- Environment variables:
  - CAFE_API_BASE_URL=https://wadahbekumpul.vercel.app/api/v1
  - CAFE_ADMIN_ID=<ID admin kafe>
  - CAFE_ADMIN_PIN=<PIN admin kafe>
  - PROMO_API_KEY=<secret API key service>
  - TIMEZONE=Asia/Makassar
  - CONCURRENCY=8
  - HTTP_TIMEOUT=15
- Jangan menambahkan GEMINI_API_KEY karena kode Busy Hours saat ini tidak
  menggunakan Gemini.
- Uji:
  GET /health
  GET /api/v1/forecast/busy-hours?date=<tanggal-YYYY-MM-DD>&weeks=8
  dengan header X-API-Key bila PROMO_API_KEY diisi.

Service 4 - Promo Recommender
- Nama service: promo-recommender-api
- Root Directory: /Ai_Engginer/promo-recommender
- Builder: Dockerfile
- Health check: /health
- Environment variables:
  - CAFE_API_BASE_URL=https://wadahbekumpul.vercel.app/api/v1
  - CAFE_ADMIN_ID=<ID admin kafe>
  - CAFE_ADMIN_PIN=<PIN admin kafe>
  - PROMO_API_KEY=<secret API key service>
  - TIMEZONE=Asia/Makassar
  - CONCURRENCY=8
  - HTTP_TIMEOUT=15
  - DETAIL_CACHE_SIZE=5000
- Uji:
  GET /health
  GET /api/v1/promos/recommendations?days=14&top_n=3
  dengan header X-API-Key bila PROMO_API_KEY diisi.

Service 5 - Expense Classifier
- Nama service: expense-classifier-api
- Root Directory: /Ai_Engginer/expense-classifier
- Builder: Dockerfile
- Health check: /health
- Environment variables:
  - CLASSIFIER_API_KEY=<secret API key service>
  - GEMINI_API_KEY=<secret Gemini API key>
  - GEMINI_MODEL=gemini-3.5-flash-lite
  - TIMEZONE=Asia/Makassar
  - HTTP_TIMEOUT=20
- Uji:
  GET /health
  POST /api/v1/expenses/classify dengan header X-API-Key dan body:
  {"description":"Beli matcha 1000ml Rp85.000 tunai"}

Checklist setelah deploy:
- Semua lima service berstatus Running/Healthy.
- Semua health check mengembalikan HTTP 200.
- Domain publik sudah dibuat untuk masing-masing service.
- Endpoint protected menolak request tanpa X-API-Key.
- Endpoint protected berhasil dipanggil dengan X-API-Key yang benar.
- Chatbot Lokal/API dapat membaca Neon dan menjawab pertanyaan 180 hari.
- Busy Hours dan Promo Recommender dapat login ke API kafe.
- Expense Classifier dapat memanggil Gemini.
- Jangan menampilkan API key, PIN, atau DATABASE_URL pada output.
- Buat ringkasan akhir berisi:
  nama service,
  root directory,
  domain,
  status health,
  variabel yang sudah diisi,
  dan error yang masih tersisa.
```
