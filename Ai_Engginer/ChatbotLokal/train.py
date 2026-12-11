from __future__ import annotations

import csv
from pathlib import Path

import joblib
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from app.model import preprocess_text

DATA_PATH = (
    Path(__file__).resolve().parent.parent
    / "Data_Train"
    / "translated_final1.csv"
)
MODEL_PATH = Path(__file__).resolve().parent / "models" / "local_intent_pipeline.joblib"

INTENT_MAP = {
    "cancel_order": "pemesanan",
    "change_order": "pemesanan",
    "change_shipping_address": "pemesanan",
    "check_cancellation_fee": "pemesanan",
    "check_invoice": "pemesanan",
    "check_payment_methods": "tanya_produk",
    "check_refund_policy": "tanya_produk",
    "complaint": "keluhan",
    "contact_customer_service": "keluhan",
    "contact_human_agent": "keluhan",
    "create_account": "lainnya",
    "delete_account": "lainnya",
    "delivery_options": "tanya_produk",
    "delivery_period": "pemesanan",
    "edit_account": "lainnya",
    "get_invoice": "pemesanan",
    "get_refund": "keluhan",
    "newsletter_subscription": "lainnya",
    "payment_issue": "keluhan",
    "place_order": "pemesanan",
    "recover_password": "lainnya",
    "registration_problems": "keluhan",
    "review": "lainnya",
    "set_up_shipping_address": "lainnya",
    "switch_account": "lainnya",
    "track_order": "pemesanan",
    "track_refund": "keluhan",
}

EXTRA_SAMPLES: dict[str, list[str]] = {
    "tanya_produk": [
        "Kak, kaos hitam ukuran L masih ready ga? harganya berapa?",
        "Ada stok produk ini?",
        "Berapa ongkir ke Samarinda?",
        "Promo hari ini apa?",
        "Jam buka toko kapan?",
        "Bahan produk ini dari apa?",
        "Cara pakai produknya gimana?",
        "Apakah ukuran XL masih tersedia?",
        "Harga warna biru berapa?",
        "Ada pilihan varian lain nggak?",
        "Ongkir ke Balikpapan berapa?",
        "Berapa biaya pengiriman ke Samarinda?",
        "Boleh cek stok barang ini?",
        "Kapan toko buka?",
        "Lokasi toko ada di mana?",
        "Ada diskon untuk pembelian banyak?",
        "Syarat promo ini apa?",
        "Produk ini terbuat dari bahan apa?",
        "Cara penggunaan barang ini bagaimana?",
    ],
    "pemesanan": [
        "Aku mau pesan 2 ya, kirim ke Samarinda",
        "Bagaimana status pesanan saya?",
        "Saya mau batalkan pesanan",
        "Cek pesanan nomor 123",
        "Mau ubah alamat pengiriman",
        "Sudah bayar, kapan dikirim?",
        "Checkout pesanan saya",
        "Saya mau beli tiga barang",
        "Pesanan nomor AB12 belum dikirim",
        "Kapan pesanan saya dikirim?",
        "Bisa ubah alamat setelah checkout?",
        "Mau ganti ukuran pesanan",
        "Batalin pesanan gue",
        "Saya ingin membatalkan pesanan",
        "Cek status pembayaran pesanan",
        "Sudah transfer, kapan proses?",
        "Nomor pesanan saya 12345",
        "Bagaimana cara cek resi?",
        "Pesanan belum sampai juga",
    ],
    "keluhan": [
        "Pesanan saya udah seminggu belum sampai, kecewa banget!",
        "Barangnya rusak, mau tukar.",
        "Produk salah kirim dan tidak sesuai.",
        "Pelayanannya buruk banget.",
        "Minta refund sekarang.",
        "Pesanan gagal dan uang belum kembali.",
        "Saya marah karena barang belum diterima.",
        "Barang yang dikirim salah ukuran.",
        "Produk yang datang salah warna.",
        "Pesanan salah varian, mohon ditukar.",
        "Barangnya tidak sesuai pesanan.",
        "Barang yang dikirim tidak cocok.",
        "Pesanan belum dikirim setelah seminggu.",
        "Pengiriman belum terjadi sampai sekarang.",
        "Kirimannya salah barang.",
        "Saya kecewa karena pesanan salah kirim.",
        "Produk cacat dan mau refund.",
        "Barang rusak, tolong diganti.",
        "Saya mau komplain barang yang diterima.",
        "Pesanan terlambat dan saya tidak puas.",
        "Sudah lama belum ada pengiriman.",
    ],
    "lainnya": [
        "Halo kak, selamat siang",
        "Terima kasih ya",
        "Cuaca hari ini hujan ya",
        "Halo",
        "Sampai jumpa",
        "Pesan ini tidak jelas",
        "Beli mobil baru",
        "Selamat pagi kak",
        "Terima kasih atas bantuannya",
        "Apakah kamu robot?",
        "Sampai bertemu lagi",
        "Coba lagi nanti",
        "Keterangan ini tidak jelas",
        "Saya bingung harus mulai dari mana",
        "Mau bertanya sesuatu",
        "Tidak ada pertanyaan",
    ],
}


def build_pipeline() -> Pipeline:
    features = FeatureUnion([
        (
            "word",
            TfidfVectorizer(
                ngram_range=(1, 2),
                max_features=50_000,
                sublinear_tf=True,
                preprocessor=preprocess_text,
            ),
        ),
        (
            "char",
            TfidfVectorizer(
                analyzer="char_wb",
                ngram_range=(2, 5),
                max_features=50_000,
                sublinear_tf=True,
                preprocessor=preprocess_text,
            ),
        ),
    ])
    classifier = CalibratedClassifierCV(
        LinearSVC(
            class_weight="balanced",
            random_state=42,
            dual=False,
            max_iter=5_000,
        ),
        cv=3,
        ensemble=False,
    )
    return Pipeline([("features", features), ("clf", classifier)])


def load_dataset(path: Path) -> tuple[list[str], list[str]]:
    instructions: list[str] = []
    intents: list[str] = []

    with path.open("r", encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        required = {"instruction", "intent"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Kolom CSV tidak lengkap: {', '.join(sorted(missing))}")

        for row in reader:
            instruction = row["instruction"].strip()
            intent = row["intent"].strip()
            if instruction and intent:
                instructions.append(instruction)
                intents.append(INTENT_MAP.get(intent, "lainnya"))

    for intent, samples in EXTRA_SAMPLES.items():
        instructions.extend(samples)
        intents.extend([intent] * len(samples))

    if len(instructions) < 100:
        raise ValueError("Dataset terlalu kecil untuk dilatih.")
    return instructions, intents


def train(data_path: Path = DATA_PATH) -> Path:
    instructions, intents = load_dataset(data_path)
    train_texts, test_texts, train_labels, test_labels = train_test_split(
        instructions,
        intents,
        test_size=0.20,
        random_state=42,
        stratify=intents,
    )

    validation_pipeline = build_pipeline()
    validation_pipeline.fit(train_texts, train_labels)
    predictions = validation_pipeline.predict(test_texts)
    print(
        "Validasi hold-out: "
        f"accuracy={accuracy_score(test_labels, predictions):.4f}, "
        f"macro_f1={f1_score(test_labels, predictions, average='macro'):.4f}"
    )

    full_pipeline = build_pipeline()
    full_pipeline.fit(instructions, intents)

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(full_pipeline, MODEL_PATH, compress=3)
    return MODEL_PATH


if __name__ == "__main__":
    model_path = train()
    print(f"Model disimpan ke {model_path}")
