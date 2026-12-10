import asyncio
import json

import httpx

from app.config import Settings
from app.gemini import GeminiClient


def test_gemini_response_is_parsed_as_typed_suggestion():
    suggestion = {
        "category": "Bahan Baku",
        "category_confidence": 0.96,
        "reason": "Matcha adalah bahan minuman.",
        "amount": None,
        "date": None,
        "material_name": "Matcha",
        "package_count": 1,
        "content_per_package": 1000,
        "unit": "ml",
        "payment_method": "Tidak dicatat",
    }

    async def run():
        client = GeminiClient(Settings(gemini_api_key="test-key"))
        await client._http.aclose()

        def handler(request: httpx.Request) -> httpx.Response:
            assert request.headers["x-goog-api-key"] == "test-key"
            body = json.loads(request.content)
            assert body["generationConfig"]["responseMimeType"] == "application/json"
            assert "Matcha 1000ml" in body["contents"][0]["parts"][0]["text"]
            return httpx.Response(200, json={
                "candidates": [{
                    "content": {"parts": [{"text": json.dumps(suggestion)}]}
                }]
            })

        client._http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            result = await client.classify_expense("Matcha 1000ml")
        finally:
            await client.aclose()

        assert result.category == "Bahan Baku"
        assert result.amount is None
        assert result.content_per_package == 1000
        assert result.unit == "ml"

    asyncio.run(run())
