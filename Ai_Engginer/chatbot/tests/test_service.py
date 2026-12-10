import asyncio

from app.config import Settings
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


class FakeGemini:
    async def answer(self, question, context):
        self.question = question
        self.context = context
        return "Kopi Susu paling banyak terjual."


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
