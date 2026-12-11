from __future__ import annotations

from typing import Literal

Intent = Literal["tanya_produk", "pemesanan", "keluhan", "lainnya"]
Route = Literal["rag", "alur_pemesanan", "pemilik_usaha", "fallback"]

ROUTES: dict[Intent, Route] = {
    "tanya_produk": "rag",
    "pemesanan": "alur_pemesanan",
    "keluhan": "pemilik_usaha",
    "lainnya": "fallback",
}

REASONS: dict[Intent, str] = {
    "tanya_produk": "Menanyakan informasi produk atau kebijakan umum.",
    "pemesanan": "Pelanggan melakukan atau menanyakan aktivitas pesanan.",
    "keluhan": "Pesan menyampaikan masalah atau ketidakpuasan.",
    "lainnya": "Pesan tidak termasuk permintaan produk, pesanan, atau keluhan.",
}

ADMIN_ANSWERS: dict[Intent, str] = {
    "tanya_produk": (
        "Untuk menjawab pertanyaan produk, cek nama produk, harga, stok, varian, "
        "bahan, promo, dan kebijakan yang tersedia. Jika detailnya belum ada, "
        "jelaskan bagian yang perlu dikonfirmasi kepada pemilik usaha."
    ),
    "pemesanan": (
        "Untuk membantu penanganan pesanan, cek nomor pesanan, status pembayaran, "
        "status pengiriman, dan langkah berikutnya. Jelaskan status dengan jelas "
        "dan sebutkan tindakan yang masih perlu dilakukan."
    ),
    "keluhan": (
        "Untuk menangani keluhan, catat masalah, nomor pesanan, waktu kejadian, "
        "serta bukti yang tersedia. Ringkas masalahnya dan teruskan ke pemilik "
        "usaha bila tindakan atau keputusan membutuhkan persetujuan."
    ),
    "lainnya": (
        "Saya siap membantu sebagai asisten admin. Jelaskan pertanyaan atau data "
        "yang ingin diperiksa agar saya dapat memberikan arahan yang lebih tepat."
    ),
}

COMPLAINT_CUES = (
    "rusak",
    "cacat",
    "salah kirim",
    "barang salah",
    "produk salah",
    "kiriman salah",
    "salah ukuran",
    "salah warna",
    "salah varian",
    "tidak sesuai",
    "tidak cocok",
    "kecewa",
    "marah",
    "komplain",
    "keluhan",
    "terlambat",
    "belum sampai",
    "belum diterima",
    "belum dikirim",
    "belum diantar",
    "pengiriman belum",
    "buruk",
    "gagal",
    "error",
    "mau refund",
    "minta refund",
    "mau retur",
    "minta retur",
    "mau tukar",
    "minta tukar",
)

ORDER_CUES = (
    "mau pesan",
    "mau beli",
    "checkout",
    "cekout",
    "pesanan saya",
    "status pesanan",
    "cek pesanan",
    "batalkan pesanan",
    "batalin pesanan",
    "ubah pesanan",
    "ganti pesanan",
    "nomor pesanan",
    "status pembayaran",
    "pembayaran saya",
    "pengiriman saya",
)

PRODUCT_CUES = (
    "harga",
    "brp",
    "stok",
    "ready",
    "tersedia",
    "ukuran",
    "varian",
    "warna",
    "bahan",
    "spesifikasi",
    "promo",
    "diskon",
    "jam buka",
    "lokasi",
    "alamat",
    "ongkir",
    "cara pakai",
    "kebijakan",
    "metode pembayaran",
    "transaksi",
    "penjualan",
    "terjual",
    "terlaris",
    "paling banyak",
    "paling laris",
    "omzet",
    "omset",
    "pendapatan",
    "revenue",
    "keuntungan",
    "laba",
    "profit",
    "kerugian",
    "rugi",
    "loss",
    "pengeluaran",
    "expense",
    "biaya",
    "beban",
    "hpp",
    "berapa",
    "apa",
    "siapa",
    "kapan",
    "dimana",
    "di mana",
    "mengapa",
    "kenapa",
    "bagaimana",
    "tabel",
    "table",
    "database",
    "data",
)

AMBIGUOUS_CUES = (
    "tidak jelas",
    "gak jelas",
    "ga jelas",
    "bingung",
    "gak ngerti",
    "ga ngerti",
    "tidak ngerti",
    "tidak paham",
)


def rule_intent(text: str) -> tuple[Intent, float] | None:
    normalized = f" {text.lower()} "
    if any(cue in normalized for cue in COMPLAINT_CUES):
        return "keluhan", 0.82
    if any(cue in normalized for cue in ORDER_CUES):
        return "pemesanan", 0.82
    if any(cue in normalized for cue in PRODUCT_CUES):
        return "tanya_produk", 0.82
    if any(cue in normalized for cue in AMBIGUOUS_CUES):
        return "lainnya", 0.35
    return None


def classification_for(intent: Intent, confidence: float) -> dict[str, object]:
    return {
        "intent": intent,
        "confidence": round(max(0.0, min(1.0, confidence)), 4),
        "alasan": REASONS[intent],
        "rute": ROUTES[intent],
    }


def answer_for(question: str, intent: Intent) -> str:
    normalized = question.lower()
    if intent == "tanya_produk":
        if "harga" in normalized:
            return "Untuk menjawab harga, cek daftar harga atau harga aktif pada produk yang ditanyakan. Jika harga berbeda menurut varian, sebutkan masing-masing harga."
        if "stok" in normalized or "ready" in normalized:
            return "Untuk menjawab ketersediaan, cek stok aktual atau status ketersediaan produk. Jika stok habis, berikan pilihan varian atau tanggal pengisian berikutnya."
        if "promo" in normalized or "diskon" in normalized:
            return "Untuk menjawab promo, cek periode promo, syarat, produk yang berlaku, dan batas penggunaannya. Jangan menjanjikan promo yang tidak tercantum."
    if intent == "pemesanan":
        if "status" in normalized:
            return "Untuk cek status pesanan, gunakan nomor pesanan dan lihat status pembayaran serta pengiriman. Ringkas status terbaru dan tindakan berikutnya."
        if "batal" in normalized:
            return "Untuk pembatalan, cek apakah pesanan masih dapat dibatalkan. Jika sudah diproses, jelaskan bahwa pembatalan perlu dikonfirmasi pemilik usaha."
    if intent == "keluhan":
        return "Catat masalah, nomor pesanan, waktu kejadian, dan bukti yang tersedia. Berikan ringkasan masalah dan tindak lanjut yang dapat dilakukan."
    return ADMIN_ANSWERS[intent]
