from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


class FakeCafe:
    async def get_menus(self):
        return [{"name": "Kopi Susu", "category": "Kopi", "price": 18000}]

    async def get_transactions(self, day):
        return [{"status": "SELESAI", "items_summary": "1× Kopi Susu"}]


class FakeGemini:
    def __init__(self):
        self.history = None

    async def assist(self, question, context, history=None):
        assert question == "Bagaimana cara menangani barang rusak?"
        assert context["menus"][0]["name"] == "Kopi Susu"
        self.history = history
        return {
            "answer": "Catat masalah, nomor pesanan, dan bukti, lalu teruskan ke pemilik usaha.",
            "intent": "keluhan",
            "confidence": 0.96,
            "alasan": "Ada komplain barang rusak.",
            "rute": "pemilik_usaha",
        }


def test_chat_endpoint_requires_key_and_returns_classification():
    gemini = FakeGemini()
    app = create_app(
        settings=Settings(chatbot_api_key="secret", timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
        gemini_client=gemini,
    )
    with TestClient(app) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert "CHATBOT_API_KEY" in page.text
        assert client.get("/ui/app.js").status_code == 200

        unauthorized = client.post(
            "/api/v1/chat",
            json={"question": "Bagaimana cara menangani barang rusak?"},
        )
        assert unauthorized.status_code == 401

        response = client.post(
            "/api/v1/chat",
            headers={"X-API-Key": "secret"},
            json={
                "question": "Bagaimana cara menangani barang rusak?",
                "days": 180,
                "as_of": "2026-12-11",
                "history": [{"role": "user", "text": "Pesanan sebelumnya"}],
            },
        )
        assert response.status_code == 200
        assert gemini.history == [{"role": "user", "text": "Pesanan sebelumnya"}]
        assert response.json() == {
            "answer": "Catat masalah, nomor pesanan, dan bukti, lalu teruskan ke pemilik usaha.",
            "intent": "keluhan",
            "confidence": 0.96,
            "alasan": "Ada komplain barang rusak.",
            "rute": "pemilik_usaha",
            "source": "gemini",
            "data_period": {
                "start": "2026-06-15",
                "end": "2026-12-11",
                "days": 180,
            },
        }

        too_many_days = client.post(
            "/api/v1/chat",
            headers={"X-API-Key": "secret"},
            json={"question": "Berapa penjualan?", "days": 181},
        )
        assert too_many_days.status_code == 400
