import asyncio
import json

import httpx
import pytest

from app.config import Settings
from app.gemini import GeminiApiError, GeminiClient


def test_generate_uses_gemini_api_key_header_and_extracts_text():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path.endswith("/models/gemini-3.5-flash-lite:generateContent")
        assert request.headers["x-goog-api-key"] == "test-key"
        payload = json.loads(request.content)
        assert "date" in json.loads(payload["contents"][0]["parts"][0]["text"])
        assert payload["tools"] == [{"google_search": {}}]
        return httpx.Response(
            200,
            json={
                "candidates": [{
                    "content": {"parts": [{"text": "Insight singkat."}]},
                    "groundingMetadata": {
                        "groundingChunks": [{
                            "web": {
                                "uri": "https://example.go.id/holiday",
                                "title": "Kalender resmi",
                            },
                        }],
                    },
                }],
            },
        )

    async def run():
        http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        client = GeminiClient(
            Settings(gemini_api_key="test-key", gemini_model="Gemini-3.5-Flash-Lite"),
            http,
        )
        try:
            return await client._generate({"date": "2026-12-09"})
        finally:
            await http.aclose()

    insight, sources = asyncio.run(run())
    assert insight == "Insight singkat."
    assert sources[0].title == "Kalender resmi"
    assert sources[0].url == "https://example.go.id/holiday"


def test_gemini_service_unavailable_is_reported_as_retryable():
    async def run() -> None:
        http = httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda request: httpx.Response(503, json={"error": {"message": "unavailable"}})
            )
        )
        client = GeminiClient(Settings(gemini_api_key="test-key"), http)
        try:
            with pytest.raises(GeminiApiError) as error:
                await client._generate({"type": "daily_forecast"})
            assert error.value.status_code == 503
            assert "Coba lagi" in error.value.message
        finally:
            await http.aclose()

    asyncio.run(run())
