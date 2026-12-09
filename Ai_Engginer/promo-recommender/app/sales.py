"""Menghitung penjualan per menu dari API kafe.

Dua sumber data:
- "detail"  (akurat, bawaan): ambil daftar transaksi per hari lalu detail tiap transaksi
            (menu_id + qty). Detail di-cache, jadi panggilan berikutnya hanya
            mengambil transaksi baru.
- "summary" (cepat, perkiraan): membaca teks `items_summary` dari daftar transaksi
            ("2× Kopi Susu, 1× Americano") dan mencocokkan ke nama menu.
"""
from __future__ import annotations

import asyncio
import re
from collections import OrderedDict
from collections.abc import Sequence
from datetime import date, datetime
from typing import Literal

from .client import CafeApiError, CafeClient
from .models import Menu, MenuSales

Source = Literal["detail", "summary"]

_SEGMENT = re.compile(r"(\d+)\s*[×xX]\s*(.+?)(?=,\s*\d+\s*[×xX]\s|$)", re.S)
_TRAILING_PAREN = re.compile(r"\s*\([^()]*\)\s*$")


def _norm(name: str) -> str:
    return " ".join(name.lower().split())


def parse_items_summary(summary: str | None) -> list[tuple[int, str]]:
    """'2× Kopi Susu (Shot), 1× Americano' -> [(2, 'Kopi Susu (Shot)'), (1, 'Americano')]"""
    return [(int(q), n.strip()) for q, n in _SEGMENT.findall(summary or "")]


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _bump(sales: dict[int, MenuSales], menu_id: int, qty: int, revenue: int, when: datetime | None) -> None:
    s = sales.setdefault(menu_id, MenuSales(menu_id=menu_id))
    s.units += qty
    s.revenue += revenue
    if when and (s.last_sold_at is None or when > s.last_sold_at):
        s.last_sold_at = when


class SalesCollector:
    def __init__(self, client: CafeClient, cache_size: int = 5000) -> None:
        self._client = client
        self._cache: OrderedDict[str, list[dict]] = OrderedDict()
        self._cache_size = cache_size

    async def collect(
        self, days: Sequence[date], menus: Sequence[Menu], source: Source = "detail"
    ) -> tuple[dict[int, MenuSales], list[str]]:
        day_lists = await asyncio.gather(*(self._client.get_transactions(d) for d in days))
        txs = [tx for lst in day_lists for tx in lst if tx.get("status", "SELESAI") == "SELESAI"]
        sales: dict[int, MenuSales] = {}
        warnings: list[str] = []
        if source == "summary":
            self._from_summary(txs, menus, sales, warnings)
        else:
            await self._from_detail(txs, sales, warnings)
        return sales, warnings

    # ----- sumber: detail -----
    async def _items_for(self, tx: dict) -> list[dict]:
        tx_id = str(tx["id"])
        if tx_id in self._cache:
            self._cache.move_to_end(tx_id)
            return self._cache[tx_id]
        detail = await self._client.get_transaction(tx_id)
        items = [
            {"menu_id": int(i["menu_id"]), "qty": int(i["qty"]), "unit_price": int(i.get("unit_price", 0))}
            for i in detail.get("items", [])
        ]
        self._cache[tx_id] = items
        while len(self._cache) > self._cache_size:
            self._cache.popitem(last=False)
        return items

    async def _from_detail(self, txs: list[dict], sales: dict[int, MenuSales], warnings: list[str]) -> None:
        results = await asyncio.gather(*(self._items_for(tx) for tx in txs), return_exceptions=True)
        failed = 0
        first_error: CafeApiError | None = None
        for tx, result in zip(txs, results):
            if isinstance(result, CafeApiError):
                failed += 1
                first_error = first_error or result
                continue
            if isinstance(result, BaseException):
                raise result
            when = _parse_dt(tx.get("occurred_at"))
            for item in result:
                _bump(sales, item["menu_id"], item["qty"], item["qty"] * item["unit_price"], when)
        if txs and failed == len(txs) and first_error:
            raise first_error
        if failed:
            warnings.append(f"{failed} dari {len(txs)} transaksi gagal dibaca, hasil mungkin kurang akurat.")

    # ----- sumber: summary -----
    @staticmethod
    def _from_summary(txs: list[dict], menus: Sequence[Menu], sales: dict[int, MenuSales],
                      warnings: list[str]) -> None:
        by_name = {_norm(m.name): m for m in menus}
        unmatched = 0
        for tx in txs:
            when = _parse_dt(tx.get("occurred_at"))
            for qty, name in parse_items_summary(tx.get("items_summary")):
                menu = by_name.get(_norm(name)) or by_name.get(_norm(_TRAILING_PAREN.sub("", name)))
                if menu is None:
                    unmatched += 1
                    continue
                _bump(sales, menu.id, qty, qty * menu.price, when)
        warnings.append("Sumber 'summary' bersifat perkiraan (membaca teks ringkasan transaksi).")
        if unmatched:
            warnings.append(f"{unmatched} item pada ringkasan transaksi tidak cocok dengan nama menu aktif.")
