import asyncio

import httpx

from app.config import Settings
from app.gemini import GeminiApiError, GeminiClient, validate_assist, validate_classification


class FakeResponse:
    status_code = 200

    def json(self):
        return {
            "candidates": [{
                "content": {
                    "parts": [{
                        "text": (
                            '{"intent":"pemesanan","confidence":0.96,'
                            '"alasan":"Pelanggan ingin memesan.","rute":"alur_pemesanan"}'
                        )
                    }]
                }
            }]
        }


class FakeHttp:
    async def post(self, url, headers, json):
        assert "generateContent" in url
        assert json["generationConfig"]["responseMimeType"] == "application/json"
        assert json["generationConfig"]["responseSchema"]["required"] == [
            "intent",
            "confidence",
            "alasan",
            "rute",
        ]
        return FakeResponse()


class FakeAssistResponse:
    status_code = 200

    def json(self):
        return {
            "candidates": [{
                "content": {
                    "parts": [{
                        "text": (
                            '{"answer":"Cek status pesanan dan jelaskan langkah berikutnya.",'
                            '"intent":"pemesanan","confidence":0.94,'
                            '"alasan":"Pertanyaan tentang status pesanan.","rute":"alur_pemesanan"}'
                        )
                    }]
                }
            }]
        }


class FakeAssistHttp:
    async def post(self, url, headers, json):
        assert json["systemInstruction"]["parts"][0]["text"].startswith(
            'Kamu adalah "Asisten Admin"'
        )
        assert json["contents"][0]["role"] == "user"
        assert json["contents"][0]["parts"][0]["text"] == "Menu sebelumnya"
        assert json["contents"][1]["role"] == "model"
        assert json["contents"][1]["parts"][0]["text"] == "Jawaban sebelumnya"
        assert "<DATA>" in json["contents"][-1]["parts"][0]["text"]
        assert json["generationConfig"]["responseSchema"]["required"] == [
            "answer",
            "intent",
            "confidence",
            "alasan",
            "rute",
        ]
        return FakeAssistResponse()


def test_classify_parses_and_validates_json():
    client = GeminiClient(Settings(gemini_api_key="test-key"))
    client._http = FakeHttp()

    result = asyncio.run(client.classify("Aku mau pesan 2 ya"))

    assert result == {
        "intent": "pemesanan",
        "confidence": 0.96,
        "alasan": "Pelanggan ingin memesan.",
        "rute": "alur_pemesanan",
    }


def test_validate_classification_rejects_mismatched_route():
    try:
        validate_classification({
            "intent": "keluhan",
            "confidence": 0.9,
            "alasan": "Ada masalah.",
            "rute": "rag",
        })
    except GeminiApiError as error:
        assert "Rute" in error.message
    else:
        raise AssertionError("Rute yang tidak sesuai harus ditolak.")


def test_assist_returns_answer_and_classification():
    client = GeminiClient(Settings(gemini_api_key="test-key"))
    client._http = FakeAssistHttp()

    result = asyncio.run(client.assist(
        "Cek status pesanan",
        {"menus": []},
        [
            {"role": "user", "text": "Menu sebelumnya"},
            {"role": "assistant", "text": "Jawaban sebelumnya"},
        ],
    ))

    assert result["answer"] == "Cek status pesanan dan jelaskan langkah berikutnya."
    assert result["intent"] == "pemesanan"


def test_validate_assist_requires_answer():
    try:
        validate_assist({
            "intent": "lainnya",
            "confidence": 0.4,
            "alasan": "Ragu.",
            "rute": "fallback",
        })
    except GeminiApiError as error:
        assert "Jawaban" in error.message
    else:
        raise AssertionError("Jawaban kosong harus ditolak.")


class RetryHttp:
    def __init__(self):
        self.calls = 0

    async def post(self, url, headers, json):
        self.calls += 1
        if self.calls == 1:
            response = FakeAssistResponse()
            response.status_code = 503
            return response
        return FakeAssistResponse()


def test_assist_retries_retryable_http_errors():
    client = GeminiClient(Settings(gemini_api_key="test-key"))
    http = RetryHttp()
    client._http = http

    result = asyncio.run(client.assist("Cek status", {"menus": []}))

    assert result["answer"]
    assert http.calls == 2


class EmptyResponse:
    status_code = 200

    def json(self):
        return {"candidates": []}


class EmptyHttp:
    async def post(self, url, headers, json):
        return EmptyResponse()


def test_assist_empty_response_has_fallback_reason():
    client = GeminiClient(Settings(gemini_api_key="test-key"))
    client._http = EmptyHttp()

    try:
        asyncio.run(client.assist("Cek status", {"menus": []}))
    except GeminiApiError as error:
        assert error.fallback_reason == "empty_response"
    else:
        raise AssertionError("Respons kosong harus ditolak.")


class TimeoutHttp:
    async def post(self, url, headers, json):
        raise httpx.TimeoutException("timeout")


def test_assist_timeout_has_fallback_reason():
    client = GeminiClient(Settings(gemini_api_key="test-key"))
    client._http = TimeoutHttp()

    try:
        asyncio.run(client.assist("Cek status", {"menus": []}))
    except GeminiApiError as error:
        assert error.fallback_reason == "timeout"
        assert error.retry_count == 3
    else:
        raise AssertionError("Timeout harus ditolak.")
