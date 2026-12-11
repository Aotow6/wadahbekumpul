import asyncio
from datetime import date, timedelta

from app.config import Settings
from app.gemini import GeminiApiError
from app.service import ChatService, _summary_counts


class FakeCafe:
    async def get_menus(self):
        return [
            {"id": 1, "name": "Kopi Susu", "category": "Kopi", "price": 18000, "hpp": 6000},
            {"id": 2, "name": "Americano", "category": "Kopi", "price": 15000},
        ]

    async def get_transactions(self, day):
        return [
            {
                "id": "private-transaction-id",
                "customer_name": "Nama Pelanggan",
                "status": "SELESAI",
                "items_summary": "2× Kopi Susu (Shot), 1× Americano",
            },
            {"status": "BATAL", "items_summary": "99× Americano"},
        ]

    async def get_transactions_range(self, start, end):
        result = []
        current = start
        while current <= end:
            result.append(await self.get_transactions(current))
            current += timedelta(days=1)
        return result

    async def get_all_tables(self, start, end, sanitize=True):
        return {
            "expenses": [{"amount": 5000, "description": "[REDACTED]"}],
            "menus": [{"name": "Kopi Susu"}],
        }


class FakeGemini:
    async def answer(self, question, context):
        self.question = question
        self.context = context
        return "Kopi Susu paling banyak terjual."

    async def assist(self, question, context):
        self.question = question
        self.context = context
        return {
            "answer": "Cek status pesanan dan jelaskan langkah berikutnya.",
            "intent": "pemesanan",
            "confidence": 0.9,
            "alasan": "Pertanyaan tentang status pesanan.",
            "rute": "alur_pemesanan",
        }


def test_summary_counts_menu_names_with_parentheses():
    assert _summary_counts("2× Kopi Susu (Shot), 1× Americano") == {
        "Kopi Susu (Shot)": 2,
        "Americano": 1,
    }


def test_chat_context_aggregates_only_completed_sales_and_safe_menu_fields():
    async def run():
        gemini = FakeGemini()
        service = ChatService(FakeCafe(), gemini, Settings(timezone="Asia/Makassar"))
        answer, start, end = await service.reply("Menu paling laris?", days=1)

        assert answer == "Kopi Susu paling banyak terjual."
        assert start == end
        assert gemini.context["sales_summary"] == {
            "completed_transactions": 1,
            "units_sold_by_menu": [
                {"menu": "Kopi Susu (Shot)", "units_sold": 2},
                {"menu": "Americano", "units_sold": 1},
            ],
        }
        assert gemini.context["menus"] == [
            {"name": "Kopi Susu", "category": "Kopi", "price": 18000, "available": None},
            {"name": "Americano", "category": "Kopi", "price": 15000, "available": None},
        ]
        assert "customer_name" not in str(gemini.context)
        assert "private-transaction-id" not in str(gemini.context)

    asyncio.run(run())


def test_assist_uses_admin_context_and_returns_answer():
    async def run():
        gemini = FakeGemini()
        service = ChatService(FakeCafe(), gemini, Settings(timezone="Asia/Makassar"))
        result = await service.assist("Bagaimana status pesanan?", days=180)

        assert result["answer"] == "Cek status pesanan dan jelaskan langkah berikutnya."
        assert result["intent"] == "pemesanan"
        assert gemini.context["menus"][0]["name"] == "Kopi Susu"
        assert gemini.context["database_tables"]["expenses"][0]["amount"] == 5000
        assert gemini.context["period"]["days"] == 180
        assert result["data_period"]["days"] == 180

    asyncio.run(run())


def test_context_includes_monthly_transaction_analytics():
    async def run():
        gemini = FakeGemini()
        service = ChatService(FakeCafe(), gemini, Settings(timezone="Asia/Makassar"))
        await service.assist(
            "Berapa transaksi bulan Oktober?",
            days=31,
            as_of=date(2026, 10, 31),
        )

        assert gemini.context["monthly_summary"] == [{
            "month": "2026-10",
            "completed_transactions": 31,
            "units_sold_by_menu": [
                {"menu": "Kopi Susu (Shot)", "units_sold": 62},
                {"menu": "Americano", "units_sold": 31},
            ],
        }]

    asyncio.run(run())


def test_assist_returns_transparent_fallback_when_gemini_fails():
    class FailingGemini:
        async def assist(self, question, context):
            raise GeminiApiError("Layanan Gemini tidak tersedia.", 503)

    async def run():
        service = ChatService(FakeCafe(), FailingGemini(), Settings(timezone="Asia/Makassar"))
        result = await service.assist("Bagaimana status pesanan?", days=180)

        assert result["source"] == "fallback"
        assert result["intent"] == "pemesanan"
        assert result["answer"]
        assert "Gemini tidak tersedia" in result["warning"]

    asyncio.run(run())
