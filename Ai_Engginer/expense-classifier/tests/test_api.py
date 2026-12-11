from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.models import ExpenseSuggestion


class FakeGemini:
    async def classify_expense(self, description: str):
        assert description == "Beli matcha 1000ml"
        return ExpenseSuggestion(
            category="Bahan Baku",
            category_confidence=0.96,
            reason="Matcha adalah bahan yang digunakan dalam minuman.",
            amount=None,
            date=None,
            material_name="Matcha",
            package_count=1,
            content_per_package=1000,
            unit="ml",
            payment_method="Tidak dicatat",
        )


def test_classification_endpoint_auth_and_structured_suggestions():
    app = create_app(
        settings=Settings(classifier_api_key="test-key"),
        gemini_client=FakeGemini(),
    )
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        page = client.get("/")
        assert page.status_code == 200
        assert "Catat pengeluaran" in page.text
        assert "CLASSIFIER_API_KEY" in page.text
        assert 'id="item-panel"' in page.text
        assert client.get("/ui/app.js").status_code == 200

        missing_key = client.post(
            "/api/v1/expenses/classify",
            json={"description": "Beli matcha 1000ml"},
        )
        assert missing_key.status_code == 401

        response = client.post(
            "/api/v1/expenses/classify",
            headers={"X-API-Key": "test-key"},
            json={"description": "Beli matcha 1000ml"},
        )
        assert response.status_code == 200
        suggestion = response.json()["data"]
        assert suggestion["category"] == "Bahan Baku"
        assert suggestion["material_name"] == "Matcha"
        assert suggestion["content_per_package"] == 1000
        assert suggestion["unit"] == "ml"
        assert suggestion["amount"] is None


def test_classification_rejects_empty_or_oversized_description():
    app = create_app(
        settings=Settings(classifier_api_key="test-key"),
        gemini_client=FakeGemini(),
    )
    with TestClient(app) as client:
        for description in ("", "  ", "a" * 301):
            response = client.post(
                "/api/v1/expenses/classify",
                headers={"X-API-Key": "test-key"},
                json={"description": description},
            )
            assert response.status_code == 400
