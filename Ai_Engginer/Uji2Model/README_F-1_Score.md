# Chatbot Warung Kopi Wadah Berkumpul — Hasil Pengujian Model

Dokumen ini merangkum pengujian model pada **data uji yang disisihkan (held-out)**.
Semua angka diambil dari output sel yang sudah dijalankan di `AECaps_akhir.ipynb`
(Bagian B10 untuk mesin lokal, Bagian C5 untuk Gemini). Tidak ada angka yang dikarang.

## 1. Pemilihan metrik

Proyek ini berisi tugas **klasifikasi** dan **ekstraksi slot**, bukan rekomendasi,
sehingga *precision@k* tidak relevan. Metrik yang dipakai:

| Tugas | Metrik utama | Alasan |
|---|---|---|
| Klasifikasi intent (18 kelas) | **Macro-F1**, juga akurasi, precision/recall macro, F1 weighted/micro | Kelas seimbang tipis (6–9 contoh uji per kelas); macro-F1 memperlakukan semua intent setara |
| Klasifikasi kategori pengeluaran (6 kelas) | **Macro-F1** | Jumlah per kelas tidak seimbang (mis. Promosi 28 vs Bahan Baku 70) |
| Parsing slot `catat_transaksi` | **Exact match**, **Micro-F1 level field**, akurasi status | Output berupa struktur (menu, jumlah, tambahan, metode bayar), bukan satu label |

## 2. Data uji dan pencegahan kebocoran

- `intent_all.csv` dibagi **80/20 stratified** (seed 42): 648 baris latih, 156 baris uji.
  Pemeriksaan kebocoran setelah *preprocessing* menemukan 6 teks beririsan; keenamnya
  **dibuang dari set uji**.
- `intent_uji_tangan.csv` (108 baris, 6 per intent) adalah set kedua yang ditulis terpisah
  dengan gaya bahasa lebih bebas (slang, salah ketik). Pengecekan kebocoran terhadap data latih lulus.
- Data pengeluaran: set uji A (315 baris, dibuat dengan split bebas-bocor) dan set uji B (60 baris, dibuat terpisah).
- Model dievaluasi dari berkas yang disimpan setelah dilatih **hanya pada data latih**
  (`local_intent_pipeline.joblib`, `local_expense_pipeline.joblib`).

## 3. Hasil mesin lokal (TF-IDF kata+karakter, Linear SVC terkalibrasi)

Pemilihan model memakai 5-fold stratified CV pada data latih:
Logistic Regression macro-F1 0,9642 (±0,0094) vs **Linear SVC 0,9750 (±0,0113)**.
Ambang keyakinan terpilih: 0,40.

| Set uji | n | Akurasi | Precision (M) | Recall (M) | **F1 Macro** | F1 Weighted |
|---|---:|---:|---:|---:|---:|---:|
| Intent — `intent_test` | 156 | 0,9808 | 0,9861 | 0,9815 | **0,9819** | 0,9812 |
| Intent — uji tangan | 108 | 0,9815 | 0,9841 | 0,9815 | **0,9814** | 0,9814 |
| Kategori pengeluaran — set A | 315 | 0,8571 | 0,8764 | 0,8831 | **0,8741** | 0,8586 |
| Kategori pengeluaran — set B | 60 | 0,9500 | 0,9515 | 0,9500 | **0,9500** | 0,9500 |

Pembanding sederhana (aturan kata kunci) untuk kategori pengeluaran:
macro-F1 0,6917 (set A) dan 0,5660 (set B), sehingga model belajar jauh lebih baik daripada aturan.

**Kelas terlemah**

- Intent `intent_test`: `metode_pembayaran` (F1 0,86, precision 0,75), `di_luar_topik` (F1 0,88, recall 0,78), `pesan_antar` (F1 0,94).
- Intent uji tangan: `catat_playbox`, `pesan_antar` (F1 0,91 keduanya), `metode_pembayaran`, `playbox_info` (F1 0,92).
- Pengeluaran set A: `Perlengkapan` (F1 0,78), `Bahan Baku` dan `Operasional` (F1 0,82).

Confusion matrix intent tersimpan di `local_confusion_matrix.png`.

## 4. Hasil Gemini (few-shot via API)

Gemini diuji pada baris uji yang sama untuk intent, tetapi hanya pada **sampel 30 baris**
untuk pengeluaran dan slot (batas kuota dan biaya API).

| Set uji | n | F1 Macro Lokal | F1 Macro Gemini | Selisih (Gemini − Lokal) |
|---|---:|---:|---:|---:|
| Intent — `intent_test` | 156 | 0,9819 | 0,9873 | +0,0054 |
| Intent — uji tangan | 108 | 0,9814 | 0,9814 | +0,0001 |
| Pengeluaran — set A (sampel) | 30 | 1,0000 | 0,8969 | −0,1031 |
| Pengeluaran — set B (sampel) | 30 | 0,9327 | 0,8977 | −0,0349 |

Slot transaksi Gemini (n=30): exact match 0,5667, Micro-F1 level field 0,9907,
macro-F1 status 0,4757. Kelas `perlu_konfirmasi` hampir selalu terlewat (recall 0,11),
sehingga exact match rendah meski field individual hampir selalu benar.

Selama C5 terjadi 95 panggilan API baru dan 0 kegagalan.

## 5. Cara membaca hasil ini dengan jujur

1. **Data sintetis.** Dataset intent, slot, dan pengeluaran dibangkitkan secara sintetis
   dengan template dan variasi salah ketik. Skor mendekati 0,98 mengukur kemampuan mengenali
   pola template tersebut, bukan jaminan performa pada pesan pelanggan sungguhan.
   Notebook sendiri memberi peringatan bahwa skor setinggi itu bisa berarti data terlalu mudah.
2. **Ukuran uji kecil.** Satu kesalahan pada 156 baris menggeser akurasi sekitar 0,6 poin;
   pada sampel 30 baris sekitar 3,3 poin. Selisih Lokal vs Gemini di sampel 30 baris
   sebaiknya tidak dianggap bukti kuat.
3. **Angka yang bertentangan di notebook.** Beberapa sel lama menampilkan angka berbeda dan
   tidak dipakai di sini: Bagian B8 (sel 53) melaporkan macro-F1 intent 0,9938, tabel C4
   (sel 70) memuat 99,36%, dan sel 69 memuat angka 1,0 dari sampel 15 baris. Angka B10 (sel 55)
   dipakai karena dihitung langsung dari model tersimpan dan CSV uji dengan kode yang terlihat.
   Sebelum notebook dikumpulkan, sebaiknya sel-sel lama itu dijalankan ulang atau dihapus agar konsisten.
4. **`README_hasil.md` tertimpa.** Sel B10, C5, dan B9 menulis hasil F1 ke `README_hasil.md`,
   tetapi sel D4 (sel 90) kemudian menulis ulang berkas itu dengan isi tanpa metrik. Dokumen ini
   menggantikannya; sel 90 sebaiknya diubah agar menambahkan, bukan menimpa.
5. **Model deploy tidak boleh diuji ulang.** `deploy_intent_pipeline.joblib` dan
   `deploy_expense_pipeline.joblib` dilatih ulang dengan data uji ikut digabung (sel 90).
   Skor dari model itu pada data uji akan menggembung; gunakan hanya model B5/B7 di atas untuk evaluasi.
6. **Keterbatasan data nyata.** Kolom `jumlah_struk` tidak andal sejak 9 Oktober 2026
   (lompatan nomor struk POS). Data POS mencakup 1 September–9 November 2026.

## 6. Mereproduksi hasil

1. Letakkan `Wadah-berkumpul25.xlsx`, `dataset_harian_model.csv`, dan `dataset_menu_top5.csv` di Google Drive.
2. Jalankan notebook berurutan hingga Bagian B2 (split), B5 (pelatihan), lalu B10 (evaluasi F1).
3. Untuk Gemini, tambahkan secret `GEMINI_API_KEY` lalu jalankan Bagian C5.
   Seed dikunci ke 42 lewat `wadah_boot.py`.
