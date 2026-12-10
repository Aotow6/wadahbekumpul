from __future__ import annotations

import asyncio
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .cafe import CafeClient
from .config import Settings
from .gemini import GeminiClient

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

    async def reply(self, question: str, days: int) -> tuple[str, date, date]:
        timezone = ZoneInfo(self._settings.timezone)
        today = datetime.now(timezone).date()
        start = today - timedelta(days=days - 1)
        dates = [start + timedelta(days=offset) for offset in range(days)]

        menus, transactions_by_day = await asyncio.gather(
            self._cafe.get_menus(),
            asyncio.gather(*(self._cafe.get_transactions(day) for day in dates)),
        )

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
        for transactions in transactions_by_day:
            for transaction in transactions:
                if not isinstance(transaction, dict):
                    continue
                if transaction.get("status", "SELESAI") != "SELESAI":
                    continue
                completed_transactions += 1
                for name, quantity in _summary_counts(transaction.get("items_summary")).items():
                    units_sold[name] = units_sold.get(name, 0) + quantity

        context = {
            "period": {"start": start.isoformat(), "end": today.isoformat(), "days": days},
            "menus": menu_context,
            "sales_summary": {
                "completed_transactions": completed_transactions,
                "units_sold_by_menu": [
                    {"menu": name, "units_sold": count}
                    for name, count in sorted(units_sold.items(), key=lambda item: (-item[1], item[0]))[:100]
                ],
            },
        }
        answer = await self._gemini.answer(question, context)
        return answer, start, today
