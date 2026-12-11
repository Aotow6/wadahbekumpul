from __future__ import annotations

import asyncio
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .cafe import CafeClient
from .config import Settings
from .gemini import GeminiApiError, GeminiClient

_SUMMARY_ITEM = re.compile(r"(\d+)\s*[×xX]\s*(.+?)(?=,\s*\d+\s*[×xX]\s|$)", re.S)


def _summary_counts(summary: str | None) -> dict[str, int]:
    counts: dict[str, int] = {}
    for quantity, name in _SUMMARY_ITEM.findall(summary or ""):
        clean_name = " ".join(name.strip().split())
        if clean_name:
            counts[clean_name] = counts.get(clean_name, 0) + int(quantity)
    return counts


class ChatService:
    def __init__(self, cafe: CafeClient, gemini: GeminiClient, settings: Settings) -> None:
        self._cafe = cafe
        self._gemini = gemini
        self._settings = settings

    async def reply(self, question: str, days: int, as_of: date | None = None) -> tuple[str, date, date]:
        context, start, today = await self._build_context(days, as_of)
        answer = await self._gemini.answer(question, context)
        return answer, start, today

    async def _build_context(
        self,
        days: int,
        as_of: date | None = None,
    ) -> tuple[dict, date, date]:
        timezone = ZoneInfo(self._settings.timezone)
        today = as_of or datetime.now(timezone).date()
        start = today - timedelta(days=days - 1)
        dates = [start + timedelta(days=offset) for offset in range(days)]

        get_range = getattr(self._cafe, "get_transactions_range", None)
        get_tables = getattr(self._cafe, "get_all_tables", None)
        if get_range and get_tables:
            menus, transactions_by_day, database_tables = await asyncio.gather(
                self._cafe.get_menus(),
                get_range(start, today),
                get_tables(start, today, sanitize=True),
            )
        elif get_range:
            menus, transactions_by_day = await asyncio.gather(
                self._cafe.get_menus(),
                get_range(start, today),
            )
            database_tables = {}
        else:
            menus, transactions_by_day = await asyncio.gather(
                self._cafe.get_menus(),
                asyncio.gather(*(self._cafe.get_transactions(day) for day in dates)),
            )
            database_tables = {}

        menu_context = []
        for menu in menus[:100]:
            if not isinstance(menu, dict) or not isinstance(menu.get("name"), str):
                continue
            menu_context.append({
                "name": menu["name"][:100],
                "category": str(menu.get("category") or "")[:60],
                "price": menu.get("price"),
                "available": menu.get("is_available", menu.get("available")),
            })

        units_sold: dict[str, int] = {}
        completed_transactions = 0
        monthly_sales: dict[str, dict[str, object]] = {}
        for day, transactions in zip(dates, transactions_by_day):
            month = day.strftime("%Y-%m")
            month_summary = monthly_sales.setdefault(
                month,
                {"completed_transactions": 0, "units_sold_by_menu": {}},
            )
            month_units = month_summary["units_sold_by_menu"]
            assert isinstance(month_units, dict)
            for transaction in transactions:
                if not isinstance(transaction, dict):
                    continue
                if transaction.get("status", "SELESAI") != "SELESAI":
                    continue
                completed_transactions += 1
                month_summary["completed_transactions"] = (
                    int(month_summary["completed_transactions"]) + 1
                )
                for name, quantity in _summary_counts(transaction.get("items_summary")).items():
                    units_sold[name] = units_sold.get(name, 0) + quantity
                    month_units[name] = int(month_units.get(name, 0)) + quantity

        available_days = [day for day, transactions in zip(dates, transactions_by_day) if any(
            isinstance(tx, dict) and tx.get("status", "SELESAI") == "SELESAI" for tx in transactions
        )]
        context = {
            "period": {"start": start.isoformat(), "end": today.isoformat(), "days": days},
            "available_data_range": {
                "start": min(available_days).isoformat() if available_days else None,
                "end": max(available_days).isoformat() if available_days else None,
                "note": "Jika kosong, tidak ada transaksi selesai pada periode tersebut.",
            },
            "menus": menu_context,
            "database_tables": database_tables,
            "sales_summary": {
                "completed_transactions": completed_transactions,
                "units_sold_by_menu": [
                    {"menu": name, "units_sold": count}
                    for name, count in sorted(units_sold.items(), key=lambda item: (-item[1], item[0]))[:100]
                ],
            },
            "monthly_summary": [
                {
                    "month": month,
                    "completed_transactions": summary["completed_transactions"],
                    "units_sold_by_menu": [
                        {"menu": name, "units_sold": count}
                        for name, count in sorted(
                            summary["units_sold_by_menu"].items(),
                            key=lambda item: (-item[1], item[0]),
                        )[:100]
                    ],
                }
                for month, summary in sorted(monthly_sales.items())
            ],
        }
        return context, start, today

    async def classify(self, question: str) -> dict[str, object]:
        return await self._gemini.classify(question)

    async def assist(
        self,
        question: str,
        days: int = 180,
        as_of: date | None = None,
    ) -> dict[str, object]:
        context, _, _ = await self._build_context(days, as_of)
        try:
            result = await self._gemini.assist(question, context)
        except GeminiApiError as exc:
            result = fallback_assist(question)
            result["warning"] = f"Gemini tidak tersedia ({exc.message}); jawaban fallback digunakan."
        result["source"] = "gemini" if "warning" not in result else "fallback"
        result["data_period"] = context["period"]
        return result


def fallback_assist(question: str) -> dict[str, object]:
    normalized = f" {question.lower()} "
    complaint_cues = ("rusak", "cacat", "kecewa", "marah", "komplain", "keluhan", "belum sampai", "minta refund", "mau retur")
    order_cues = ("pesanan", "status", "pembayaran", "pengiriman", "batal", "ubah", "checkout", "cekout")
    product_cues = ("harga", "stok", "ready", "produk", "menu", "promo", "diskon", "lokasi", "ongkir")

    if any(cue in normalized for cue in complaint_cues):
        intent = "keluhan"
        confidence = 0.72
        answer = "Catat masalah, nomor pesanan, waktu kejadian, dan bukti yang tersedia. Ringkas masalahnya dan teruskan ke pemilik usaha bila keputusan membutuhkan persetujuan."
        reason = "Pertanyaan berisi tanda masalah atau ketidakpuasan."
        route = "pemilik_usaha"
    elif any(cue in normalized for cue in order_cues):
        intent = "pemesanan"
        confidence = 0.68
        answer = "Cek nomor pesanan, status pembayaran, status pengiriman, dan langkah berikutnya. Jelaskan status terbaru dengan jelas."
        reason = "Pertanyaan berkaitan dengan aktivitas pesanan."
        route = "alur_pemesanan"
    elif any(cue in normalized for cue in product_cues):
        intent = "tanya_produk"
        confidence = 0.68
        answer = "Cek data produk yang tersedia: nama, harga, stok, varian, promo, dan kebijakan. Berikan informasi yang sesuai dengan data yang ditemukan."
        reason = "Pertanyaan berkaitan dengan informasi produk atau kebijakan."
        route = "rag"
    else:
        intent = "lainnya"
        confidence = 0.4
        answer = "Saya siap membantu admin. Jelaskan pertanyaan atau data yang ingin diperiksa agar saya dapat memberikan arahan yang lebih tepat."
        reason = "Pertanyaan belum cukup spesifik untuk dipastikan."
        route = "fallback"

    return {
        "answer": answer,
        "intent": intent,
        "confidence": confidence,
        "alasan": reason,
        "rute": route,
    }
