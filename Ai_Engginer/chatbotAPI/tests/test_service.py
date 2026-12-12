import asyncio
from datetime import date, timedelta

from app.config import Settings
from app.gemini import GeminiApiError
from app.service import (
    ChatService,
    _merge_menu_context,
    _retrieve_context,
    _summary_counts,
    data_answer_for,
    fallback_assist,
)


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

    async def assist(self, question, context, history=None):
        self.question = question
        self.context = context
        return {
            "answer": "Cek status pesanan dan jelaskan langkah berikutnya.",
            "intent": "pemesanan",
            "confidence": 0.9,
            "alasan": "Pertanyaan tentang status pesanan.",
            "rute": "alur_pemesanan",
        }


class ProductCafe:
    async def get_menus(self):
        return [
            {
                "name": "Kopi Nakal",
                "category": "Kopi",
                "price": 18000,
                "available": True,
                "stock": 24,
            },
            {
                "name": "Es Teh",
                "category": "Minuman",
                "price": 6000,
                "available": False,
                "stock": 0,
            },
            {
                "name": "Kopi Susu",
                "category": "Kopi",
                "price": 12000,
                "available": True,
                "stock": 5,
            },
        ]

    async def get_transactions(self, day):
        return []


class CapturingGemini:
    def __init__(self):
        self.calls = 0
        self.context = None
        self.history = None

    async def assist(self, question, context, history=None):
        self.calls += 1
        self.context = context
        self.history = history
        return {
            "answer": "Jawaban berdasarkan data.",
            "intent": "tanya_produk",
            "confidence": 0.9,
            "alasan": "Pertanyaan produk.",
            "rute": "rag",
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
            "sales": 0.0,
            "cups": 0,
            "units_sold_by_menu": [
                {"menu": "Kopi Susu (Shot)", "units_sold": 2},
                {"menu": "Americano", "units_sold": 1},
            ],
        }
        assert gemini.context["menus"] == [
            {
                "name": "Kopi Susu",
                "category": "Kopi",
                "price": 18000,
                "available": None,
                "hpp": 6000,
            },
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
        assert "database_tables" not in gemini.context
        assert gemini.context["period"]["days"] == 180
        assert result["data_period"]["days"] == 180

    asyncio.run(run())


def test_context_includes_monthly_transaction_analytics():
    async def run():
        gemini = FakeGemini()
        service = ChatService(FakeCafe(), gemini, Settings(timezone="Asia/Makassar"))
        answer, _, _ = await service.reply(
            "Berapa transaksi bulan Oktober?",
            days=31,
            as_of=date(2026, 10, 31),
        )

        assert answer == "Kopi Susu paling banyak terjual."
        assert gemini.context["monthly_summary"] == [{
            "month": "2026-10",
            "completed_transactions": 31,
            "sales": 0.0,
            "cups": 0,
            "units_sold_by_menu": [
                {"menu": "Kopi Susu (Shot)", "units_sold": 62},
                {"menu": "Americano", "units_sold": 31},
            ],
        }]

    asyncio.run(run())


def test_assist_returns_transparent_fallback_when_gemini_fails():
    class FailingGemini:
        async def assist(self, question, context, history=None):
            raise GeminiApiError("Layanan Gemini tidak tersedia.", 503)

    async def run():
        service = ChatService(FakeCafe(), FailingGemini(), Settings(timezone="Asia/Makassar"))
        result = await service.assist("Bagaimana status pesanan?", days=180)

        assert result["source"] == "fallback"
        assert result["intent"] == "pemesanan"
        assert result["answer"]
        assert "Gemini tidak tersedia" in result["warning"]

    asyncio.run(run())


def test_ready_menu_retrieval_excludes_sold_out_items():
    async def run():
        gemini = CapturingGemini()
        service = ChatService(ProductCafe(), gemini, Settings(timezone="Asia/Makassar"))
        result = await service.assist("menu apa saja yang ready dijual", days=1)

        assert result["source"] == "local"
        assert "Kopi Nakal" in result["answer"]
        assert "Kopi Susu" in result["answer"]
        assert "Es Teh" not in result["answer"]
        assert gemini.calls == 0

    asyncio.run(run())


def test_fuzzy_product_retrieval_matches_typo():
    context = {
        "period": {"start": "2026-01-01", "end": "2026-01-01", "days": 1},
        "menus": [
            {"name": "Kopi Nakal", "price": 18000, "available": True, "stock": 24},
            {"name": "Es Teh", "price": 6000, "available": True, "stock": 10},
        ],
    }
    retrieved, count = _retrieve_context("harga kopi nakl berapa", context)

    assert count == 1
    assert retrieved["menus"][0]["name"] == "Kopi Nakal"


def test_missing_product_returns_contextual_fallback_without_gemini_call():
    async def run():
        gemini = CapturingGemini()
        service = ChatService(ProductCafe(), gemini, Settings(timezone="Asia/Makassar"))
        result = await service.assist("harga kopi tidak ada", days=1)

        assert result["source"] == "fallback"
        assert "tidak menemukan" in result["answer"].lower()
        assert "Kopi Nakal" in result["answer"]
        assert gemini.calls == 0

    asyncio.run(run())


def test_follow_up_history_is_sent_to_gemini_and_used_for_retrieval():
    async def run():
        gemini = CapturingGemini()
        service = ChatService(ProductCafe(), gemini, Settings(timezone="Asia/Makassar"))
        history = [{"role": "user", "text": "menu apa saja yang ready"}]
        await service.assist("kalau yang es?", days=1, history=history)

        assert gemini.history == history
        assert [menu["name"] for menu in gemini.context["menus"]] == ["Es Teh"]

    asyncio.run(run())


def test_fallback_answers_are_distinct_and_never_leak_internal_instruction():
    context = {
        "menus": [
            {"name": "Kopi Nakal", "price": 18000, "available": True, "stock": 24},
            {"name": "Es Teh", "price": 6000, "available": False, "stock": 0},
        ]
    }

    ready = fallback_assist("menu apa saja yang ready", context)["answer"]
    price = fallback_assist("harga kopi nakal berapa", context)["answer"]
    missing = fallback_assist("harga kopi tidak ada", context)["answer"]

    assert ready != price
    assert price != missing
    assert "Cek data produk yang tersedia" not in ready + price + missing
    assert "Kopi Nakal harganya Rp18.000" in price


def test_grounded_analytics_answers_requested_questions():
    context = {
        "period": {
            "start": "2026-06-16",
            "end": "2026-12-12",
            "days": 180,
        },
        "daily_summary": [
            {
                "day": "2026-12-11",
                "transactions": 5,
                "sales": 500000,
                "cups": 10,
                "profit_loss": 100000,
            },
            {
                "day": "2026-12-01",
                "transactions": 3,
                "sales": 300000,
                "cups": 6,
                "profit_loss": 60000,
            },
            {
                "day": "2026-10-10",
                "transactions": 4,
                "sales": 400000,
                "cups": 8,
                "profit_loss": 80000,
            },
        ],
        "database_tables": {
            "v_transaction_totals": [
                {"occurred_at": "2026-12-11", "staff_id": 7, "status": "SELESAI"},
                {"occurred_at": "2026-12-10", "staff_id": 7, "status": "SELESAI"},
                {"occurred_at": "2026-12-09", "staff_id": 9, "status": "SELESAI"},
            ],
        },
        "menus": [],
    }

    assert "5 transaksi" in data_answer_for("bagaimana penjualan kemaren?", context)
    assert "Rp800.000" in data_answer_for("omset bulan ini berapa", context)
    assert "Rp400.000" in data_answer_for("omset bulan oktober berapa", context)
    assert "Rp1.200.000" in data_answer_for("omset kita berapa", context)
    assert "Rp240.000" in data_answer_for(
        "penghasilan bersih yang kita dapatkan berapa selama ini",
        context,
    )
    assert "8 transaksi" in data_answer_for(
        "berapa transkasi yang terjadi akhir2 ini",
        context,
    )
    assert "Rincian bulanan" in data_answer_for(
        "berikan aku data tranksaksi 3 bulan terakhir",
        context,
    )
    assert "Staff ID 7" in data_answer_for(
        "siapa orang yang paling banyak melakukan tranksaksi",
        context,
    )


def test_product_and_general_questions_get_contextual_answers():
    context = {
        "period": {"start": "2026-12-01", "end": "2026-12-12", "days": 12},
        "menus": [
            {"name": "Kopi Nakal", "price": 18000, "available": True, "stock": 24},
            {"name": "Es Teh", "price": 6000, "available": False, "stock": 0},
        ],
    }

    assert "Kopi Nakal" in data_answer_for("aku mau lihat menu kita", context)
    assert "Es Teh" in data_answer_for("stok apa yang lagi habis", context)
    assert "Data varian produk belum tersedia" in data_answer_for("varian", context)
    assert "Data promo atau kebijakan belum tersedia" in data_answer_for(
        "kebijakan promo nya gimana",
        context,
    )
    assert "Saya bisa membantu" in data_answer_for(
        "kamu bisa bantu aku apa aja",
        context,
    )
    assert "Halo!" in data_answer_for("hallo", context)


def test_menu_ranking_price_filter_and_promo_suggestion():
    context = {
        "period": {"start": "2026-06-16", "end": "2026-12-12", "days": 180},
        "sales_summary": {
            "units_sold_by_menu": [
                {"menu": "Kopi Nakal", "units_sold": 100},
                {"menu": "Es Teh", "units_sold": 80},
                {"menu": "Kopi Susu", "units_sold": 60},
            ],
        },
        "menus": [
            {
                "name": "Kopi Nakal",
                "price": 18000,
                "hpp": 6000,
                "available": True,
            },
            {
                "name": "Es Teh",
                "price": 6000,
                "hpp": 2000,
                "available": True,
            },
            {
                "name": "Kopi Susu",
                "price": 15000,
                "hpp": 5000,
                "available": True,
            },
        ],
    }

    ranking = data_answer_for(
        "menu apa yang paling sering dibeli dan menu apa yang marginnya oaling besqar",
        context,
    )
    assert "Kopi Nakal (100 unit)" in ranking
    assert "Kopi Nakal (Rp12.000, 66.7%)" in ranking

    profit = data_answer_for("menu yang paling untung dijual", context)
    assert "Kopi Nakal" in profit
    assert "Rp12.000" in profit

    price_filter = data_answer_for(
        "sebutkan menu yang harganya diatas atau dibawah 15.000",
        context,
    )
    assert "Kopi Nakal" in price_filter
    assert "Es Teh" in price_filter

    promo = data_answer_for("apa saran menu yang dikasih promo?", context)
    assert "Data promo aktif belum tersedia" in promo
    assert "Kopi Nakal" in promo


def test_sales_ranking_falls_back_to_transaction_items():
    context = {
        "period": {"start": "2026-06-16", "end": "2026-12-12", "days": 180},
        "sales_summary": {"units_sold_by_menu": []},
        "database_tables": {
            "transactions": [
                {"id": 1, "status": "SELESAI"},
                {"id": 2, "status": "BATAL"},
            ],
            "menus": [
                {"id": 10, "name": "Kopi Nakal"},
                {"id": 11, "name": "Es Teh"},
            ],
            "transaction_items": [
                {"transaction_id": 1, "menu_id": 10, "qty": 3},
                {"transaction_id": 1, "menu_id": 11, "qty": 2},
                {"transaction_id": 2, "menu_id": 10, "qty": 99},
            ],
        },
        "menus": [],
    }

    answer = data_answer_for("menu apa yang paling sering dibeli", context)

    assert "Kopi Nakal (3 unit)" in answer
    assert "Es Teh (2 unit)" in answer
    assert "99" not in answer


def test_fallback_uses_precomputed_grounded_answer():
    result = fallback_assist(
        "menu apa yang paling sering dibeli",
        {
            "menus": [],
            "computed_answer": "Menu paling sering dibeli: Kopi Aren (312 unit).",
        },
    )

    assert result["answer"] == "Menu paling sering dibeli: Kopi Aren (312 unit)."


def test_local_answer_cache_avoids_second_database_build():
    class CountingCafe(ProductCafe):
        def __init__(self):
            self.calls = 0

        async def get_menus(self):
            self.calls += 1
            return await super().get_menus()

    async def run():
        cafe = CountingCafe()
        gemini = CapturingGemini()
        service = ChatService(cafe, gemini, Settings(timezone="Asia/Makassar"))

        first = await service.assist("menu apa saja yang ready", days=1)
        second = await service.assist("menu apa saja yang ready", days=1)

        assert first["source"] == "local"
        assert second["source"] == "local"
        assert cafe.calls == 1
        assert gemini.calls == 0

    asyncio.run(run())


def test_menu_context_merges_hpp_from_costing_table():
    menus = _merge_menu_context(
        [{"name": "Kopi Nakal", "price": 15000, "available": True}],
        {
            "v_menu_costing": [
                {
                    "name": "Kopi Nakal",
                    "price": 15000,
                    "hpp": 2160,
                    "margin_rp": 12840,
                }
            ]
        },
    )

    assert menus[0]["hpp"] == 2160
