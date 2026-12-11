from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.model import LocalIntentModel


def test_health() -> None:
    with TestClient(create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
    )) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_local_chat() -> None:
    with TestClient(create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
    )) as client:
        response = client.post(
            "/api/v1/chat",
            json={"question": "Barangnya rusak, mau tukar. Ada stok yang baru ga?"},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["answer"]
    assert body["intent"] == "keluhan"
    assert body["confidence"] >= 0.8
    assert body["rute"] == "pemilik_usaha"
    assert body["alasan"]


def test_local_classifier_keeps_ambiguous_message_as_other() -> None:
    with TestClient(create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
    )) as client:
        response = client.post(
            "/api/v1/chat",
            json={"question": "Pesan ini tidak jelas"},
        )

    assert response.status_code == 200
    assert response.json()["intent"] == "lainnya"
    assert response.json()["confidence"] <= 0.4


def test_local_classifier_prioritizes_complaint_over_product_cue() -> None:
    with TestClient(create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
    )) as client:
        response = client.post(
            "/api/v1/chat",
            json={"question": "Barang yang dikirim salah ukuran"},
        )

    assert response.status_code == 200
    assert response.json()["intent"] == "keluhan"
    assert response.json()["rute"] == "pemilik_usaha"


def test_local_classifier_recognizes_unshipped_order_as_complaint() -> None:
    with TestClient(create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
    )) as client:
        response = client.post(
            "/api/v1/chat",
            json={"question": "Pesanan nomor AB12 belum dikirim"},
        )

    assert response.status_code == 200
    assert response.json()["intent"] == "keluhan"
    assert response.json()["rute"] == "pemilik_usaha"


class FakeCafe:
    def __init__(self) -> None:
        self.days = []
        self.range_calls = []

    async def get_menus(self):
        return [{"name": "Kopi Susu", "price": 18000, "is_available": True}]

    async def get_transactions(self, day):
        self.days.append(day)
        return [{"status": "SELESAI", "items_summary": "1× Kopi Susu"}]

    async def get_transactions_range(self, start, end):
        self.range_calls.append((start, end))
        days = []
        current = start
        while current <= end:
            days.append(current)
            current += timedelta(days=1)
        return [await self.get_transactions(day) for day in days]

    async def get_all_tables(self, start, end, sanitize=False):
        return {
            "expenses": [{
                "amount": 5000,
                "description": "Beli bahan",
                "spent_at": "2026-12-11",
                "status": "AKTIF",
            }],
            "menus": [{"name": "Kopi Susu"}],
            "v_daily_summary": [
                {
                    "day": "2026-11-20",
                    "transactions": 3,
                    "sales": 300000,
                    "gross_profit": 120000,
                    "profit_loss": 100000,
                    "cups": 4,
                },
                {
                    "day": "2026-12-01",
                    "transactions": 1,
                    "sales": 100000,
                    "gross_profit": 40000,
                    "profit_loss": -30000,
                    "cups": 2,
                },
                {
                    "day": "2026-12-11",
                    "transactions": 1,
                    "sales": 150000,
                    "gross_profit": 60000,
                    "profit_loss": -50000,
                    "cups": 3,
                },
            ],
            "v_transaction_totals": [
                {
                    "occurred_at": "2026-12-01T10:00:00+00:00",
                    "staff_id": 1,
                    "total_amount": 100000,
                },
                {
                    "occurred_at": "2026-12-11T10:00:00+00:00",
                    "staff_id": 2,
                    "total_amount": 150000,
                },
            ],
        }


def test_local_chat_reaches_maximum_six_month_data_range() -> None:
    cafe = FakeCafe()
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=cafe,
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Berapa transaksi selesai?",
                "days": 180,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert len(cafe.days) == 180
    assert cafe.range_calls == [(date(2026, 6, 15), date(2026, 12, 11))]
    assert response.json()["data_period"] == {
        "start": "2026-06-15",
        "end": "2026-12-11",
        "days": 180,
    }
    assert "180 transaksi selesai" in response.json()["answer"]


def test_local_chat_answers_monthly_question_from_six_month_range() -> None:
    cafe = FakeCafe()
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=cafe,
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Berapa transaksi bulan Oktober?",
                "days": 180,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert "2026-10" in response.json()["answer"]
    assert "31 transaksi selesai" in response.json()["answer"]


def test_local_chat_lists_prices_for_generic_product_question() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Berapa harga produk?",
                "days": 1,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert "Kopi Susu: Rp18.000" in response.json()["answer"]


def test_local_chat_lists_availability_for_generic_stock_question() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Stok produk apa yang tersedia?",
                "days": 1,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert "Kopi Susu: tersedia" in response.json()["answer"]


def test_local_chat_answers_from_all_database_tables() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Berapa jumlah data expenses?",
                "days": 1,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert "expenses" in response.json()["answer"]
    assert "1 baris" in response.json()["answer"]


def test_local_chat_answers_5w1h_financial_questions() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
    )
    questions = [
        ("Berapa omzet bulan ini?", "Rp250.000"),
        ("Berapa keuntungan bulan ini?", "Rp100.000"),
        ("Berapa kerugian bulan ini?", "Rp80.000"),
        ("Kapan omzet tertinggi bulan ini?", "2026-12-11"),
        ("Siapa yang paling banyak menjual?", "Staff ID 2"),
        ("Di mana penjualan tertinggi?", "lokasi"),
        ("Mengapa penjualan turun bulan ini?", "turun"),
        ("Bagaimana penjualan bulan ini?", "Rp250.000"),
    ]

    with TestClient(app) as client:
        for question, expected in questions:
            response = client.post(
                "/api/v1/chat",
                json={
                    "question": question,
                    "days": 180,
                    "as_of": "2026-12-11",
                },
            )
            assert response.status_code == 200
            assert expected.lower() in response.json()["answer"].lower()


def test_local_chat_explains_when_product_detail_is_not_in_data() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={
                "question": "Bahan produk ini apa?",
                "days": 1,
                "as_of": "2026-12-11",
            },
        )

    assert response.status_code == 200
    assert "Data bahan produk belum tersedia" in response.json()["answer"]


def test_local_chat_rejects_range_above_six_months() -> None:
    app = create_app(
        LocalIntentModel(),
        settings=Settings(chatbot_local_api_key=None),
        cafe_client=FakeCafe(),
    )
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/chat",
            json={"question": "Berapa transaksi selesai?", "days": 181},
        )

    assert response.status_code == 400
