# Expense Category Classifier

Service mandiri untuk membantu mengklasifikasikan catatan pengeluaran dengan
Gemini. Halaman demo mengisi kategori dan detail barang/kemasan secara otomatis
setelah pengguna berhenti mengetik.

## Perilaku saran

- Kategori yang digunakan: Bahan Baku, Perlengkapan, Operasional, Utilitas,
  Transportasi, dan Promosi.
- Detail bahan, jumlah kemasan, isi kemasan, dan satuan hanya disarankan jika
  didukung deskripsi. Contoh `Beli matcha 1000ml` dapat mengisi kategori Bahan
  Baku, nama Matcha, dan isi 1000 ml. Kartu bahan/kemasan hanya tampil saat
  kategori yang dipilih adalah Bahan Baku; detail ini kosong dari payload untuk kategori lain.
- Nominal hanya diisi jika tertulis pada deskripsi. Tanggal default halaman
  adalah hari ini; tanggal di deskripsi dapat disarankan AI. Metode pembayaran
  default `Tidak dicatat` dan hanya berubah jika disebut jelas.
- AI hanya memberi saran. Halaman demo tidak menyimpan pengeluaran ke database.
  Periksa hasil sebelum mengirimkannya ke endpoint penyimpanan aplikasi utama.

## Menjalankan lokal

```powershell
cd expense-classifier
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Isi CLASSIFIER_API_KEY dan GEMINI_API_KEY di .env
uvicorn app.main:app --reload
```

Demo: `http://localhost:8000`\
Dokumentasi API: `http://localhost:8000/docs`
Untuk mencoba demo, tempel nilai `CLASSIFIER_API_KEY` pada kolom **Untuk uji API**.
Nilai tersebut hanya dikirim sebagai header ke service ini dan tidak disimpan.

## Endpoint

`POST /api/v1/expenses/classify` memerlukan `X-API-Key`.

```json
{
  "description": "Beli matcha 1000ml Rp85.000 tunai"
}
```

Respons berisi `category`, `category_confidence`, `reason`, `amount`, `date`,
`material_name`, `package_count`, `content_per_package`, `unit`, dan
`payment_method`. Respons berupa saran terstruktur, bukan perintah untuk
menyimpan transaksi.

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/v1/expenses/classify `
  -Headers @{ "X-API-Key" = "kunci-lokal-anda" } `
  -ContentType "application/json" `
  -Body '{"description":"Beli matcha 1000ml Rp85.000 tunai"}'
```

## Keamanan dan deploy

Simpan `GEMINI_API_KEY` dan `CLASSIFIER_API_KEY` hanya di environment server.
UI demo tidak menanam API key ke JavaScript; kunci dimasukkan manual untuk
pengujian. Integrasi ke aplikasi utama
sebaiknya memanggil service ini dari backend tepercaya; jangan mengekspos
`CLASSIFIER_API_KEY` di browser produksi. Service Render `expense-classifier-api`
ditambahkan ke `../render.yaml`.

Service ini hanya mengklasifikasikan dan tidak terhubung langsung ke database
atau endpoint simpan pengeluaran. Hubungkan responsnya ke form dan endpoint
pengeluaran aplikasi utama sesuai skema backend aplikasi tersebut.
