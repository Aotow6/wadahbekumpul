from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


class FakeCafe:
    async def get_menus(self):
        return [{"name": "Kopi Susu", "category": "Kopi", "price": 18000}]

    async def get_transactions(self, day):
        return [{"status": "SELESAI", "items_summary": "1× Kopi Susu"}]


class FakeGemini:
    async def answer(self, question, context):
        assert question == "Ada menu apa?"
        assert context["menus"][0]["name"] == "Kopi Susu"
        return "Ada Kopi Susu."


def test_chat_endpoint_requires_key_and_returns_grounded_answer():
    app = create_app(
        settings=Settings(chatbot_api_key="secret", timezone="Asia/Makassar"),
        cafe_client=FakeCafe(),
        gemini_client=FakeGemini(),
    )
    with TestClient(app) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert "CHATBOT_API_KEY" in page.text
        assert 'value="90">90 hari terakhir' in page.text
        assert client.get("/ui/app.js").status_code == 200

        unauthorized = client.post("/api/v1/chat", json={"question": "Ada menu apa?"})
        assert unauthorized.status_code == 401

        response = client.post(
            "/api/v1/chat",
            headers={"X-API-Key": "secret"},
            json={"question": "Ada menu apa?", "days": 1},
        )
        assert response.status_code == 200
        assert response.json()["answer"] == "Ada Kopi Susu."
        assert response.json()["data_period"]["days"] == 1

        ninety_days = client.post(
            "/api/v1/chat",
            headers={"X-API-Key": "secret"},
            json={"question": "Ada menu apa?", "days": 90},
        )
        assert ninety_days.status_code == 200
        assert ninety_days.json()["data_period"]["days"] == 90

        too_many_days = client.post(
            "/api/v1/chat",
            headers={"X-API-Key": "secret"},
            json={"question": "Ada menu apa?", "days": 91},
        )
        assert too_many_days.status_code == 400
