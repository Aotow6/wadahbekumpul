# C12 — Memeriksa keseimbangan jumlah data antarkelas

## Bukti dari project

- Notebook `Uji2Model/AE2Model.ipynb` membangun dataset pengeluaran sintetis berisi 1.044 baris, dengan 729 baris train, 315 baris test A, serta test B terpisah berisi 60 baris.
- `Uji2Model/README_F-1_Score.md` menyebut enam kategori dan memberi contoh jumlah kelas yang tidak seimbang: **Promosi 28** dibanding **Bahan Baku 70**.
- Pipeline Logistic Regression dan Linear SVC menggunakan `class_weight="balanced"` agar bobot kesalahan menyesuaikan frekuensi kelas pada data latih.
- Evaluasi menggunakan macro-F1 sehingga performa tiap kelas ikut diperhitungkan.
- Hasil held-out model pengeluaran: macro-F1 **0,8741** pada test A dan **0,9500** pada test B. Baseline kata kunci memperoleh **0,6917** dan **0,5660** pada set yang sama.

## Batas bukti

Folder project tidak menyertakan CSV dataset pengeluaran atau tabel jumlah lengkap untuk seluruh enam kelas. Angka 28 dan 70 adalah contoh dalam README lama; denominator dan versi datasetnya tidak dijelaskan. Notebook juga menyebut dataset yang dibangkitkan sebagai **sintetis**, jadi angka ini tidak boleh disebut sebagai distribusi data primer UMKM atau data final tim Data Science.

## Tindak lanjut untuk memenuhi task

1. Ekspor jumlah baris tiap kategori (`value_counts()`) pada dataset yang benar-benar dipakai melatih model, sebelum split.
2. Cantumkan sumber dataset, jumlah total, dan frekuensi keenam kelas di README.
3. Jelaskan bahwa pipeline memakai `class_weight="balanced"` pada data latih.
4. Bandingkan model dengan dan tanpa pembobotan pada split atau cross-validation yang sama menggunakan macro-F1 serta metrik per kelas. Jangan mengubah test set saat membandingkan.

**Status bukti: parsial.** Penanganan imbalance sudah tampak di kode; distribusi lengkap dan dampak pembobotan belum dapat diverifikasi dari file yang ada.

## Sumber

- `Uji2Model/AE2Model.ipynb`, bagian B4–B5 dan B8 (pembuatan data, training, evaluasi).
- `Uji2Model/README_F-1_Score.md`, definisi metrik dan catatan ketidakseimbangan kategori.
