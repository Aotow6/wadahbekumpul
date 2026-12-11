import asyncio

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

    result = asyncio.run(client.assist("Cek status pesanan", {"menus": []}))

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
