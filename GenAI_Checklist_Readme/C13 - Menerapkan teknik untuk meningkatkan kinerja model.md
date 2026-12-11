# C13 — Menerapkan teknik untuk meningkatkan kinerja model

## Teknik dan hasil yang tercatat

Pipeline klasifikasi menggunakan TF-IDF kata (n-gram 1–2) dan karakter (character n-gram 2–5), `class_weight="balanced"`, serta Linear SVC terkalibrasi. Notebook membandingkan Logistic Regression dengan Linear SVC memakai macro-F1 pada cross-validation:

| Tugas | Logistic Regression | Linear SVC terkalibrasi | Perbedaan |
|---|---:|---:|---:|
| Intent, stratified 5-fold CV | 0,9642 (SD 0,0094) | **0,9750 (SD 0,0113)** | +0,0108 atau +1,08 poin persentase |
| Kategori pengeluaran, stratified group 5-fold CV | 0,7727 | **0,7842** | +0,0115 atau +1,15 poin persentase |

Hasil tersebut mendukung pemilihan Linear SVC dibanding Logistic Regression. Pada evaluasi held-out pengeluaran, model juga mengungguli baseline kata kunci: macro-F1 **0,8741 vs 0,6917** pada test A dan **0,9500 vs 0,5660** pada test B.

## Catatan threshold intent

Bagian B5 menguji threshold 0,10 hingga 0,90. Macro-F1 tertinggi yang tercatat adalah **0,9753** pada threshold 0,10 dan 0,20; pada threshold 0,40 nilainya **0,9230**. Kode kemudian memakai 0,40 sebagai **default aman** bila nilai maksimum berada di luar rentang 0,30–0,60. Karena itu, threshold 0,40 bukan threshold dengan macro-F1 tertinggi dan tidak boleh disebut meningkatkan macro-F1.

## Batas bukti dan tindak lanjut

Cross-validation membuktikan bahwa Linear SVC dipilih atas Logistic Regression pada konfigurasi yang diuji. Namun, belum ada pengukuran terpisah yang menunjukkan dampak fitur kata+karakter, class weighting, augmentasi typo/slang, atau tuning threshold. Kedua model pengeluaran pada perbandingan CV sama-sama menggunakan `class_weight="balanced"`, sehingga selisih skor tidak mengukur efek pembobotan kelas.

Untuk melengkapi bukti task, jalankan eksperimen ablation pada split dan metrik yang sama, misalnya:

- TF-IDF kata saja dibanding TF-IDF kata+karakter.
- `class_weight=None` dibanding `class_weight="balanced"`.
- Data asli dibanding data dengan augmentasi typo/slang.
- Beberapa threshold dengan tujuan yang ditetapkan sebelum evaluasi, misalnya macro-F1 atau recall `di_luar_topik`.

Laporkan mean dan standar deviasi cross-validation, perubahan dalam poin persentase, serta konfigurasi yang dipilih. Pertahankan test set sebagai evaluasi final sekali saja.

**Status bukti: parsial.** README saat ini menunjukkan pemilihan model dan metrik, tetapi belum mengisolasi dampak teknik peningkatan tertentu.

## Sumber

- `Uji2Model/AE2Model.ipynb`, bagian B5, B8, dan D1 (cross-validation, threshold, dan evaluasi).
- `Uji2Model/README_F-1_Score.md`, hasil held-out, perbandingan model, dan keterbatasan dataset.
