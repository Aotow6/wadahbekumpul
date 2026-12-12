from __future__ import annotations

import asyncio
import logging
import re
import time
import unicodedata
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from typing import Any
from zoneinfo import ZoneInfo

from .cafe import CafeClient
from .config import Settings
from .gemini import GeminiApiError, GeminiClient

log = logging.getLogger("cafe-chatbot")

_SUMMARY_ITEM = re.compile(r"(\d+)\s*[×xX]\s*(.+?)(?=,\s*\d+\s*[×xX]\s|$)", re.S)
_PRODUCT_CUES = (
    "harga",
    "stok",
    "ready",
    "tersedia",
    "ada stok",
    "produk",
    "menu",
    "promo",
    "diskon",
    "varian",
    "kebijakan",
)
_ANALYTICS_CUES = ("penjualan", "transaksi", "omzet", "pendapatan", "laris")
_READY_CUES = ("ready", "tersedia", "ada stok", "dijual", "jual")
_STOP_WORDS = {
    "apa",
    "bagaimana",
    "berapa",
    "dari",
    "dan",
    "di",
    "ini",
    "itu",
    "kalau",
    "menu",
    "maksud",
    "produk",
    "saja",
    "yang",
}
_MENU_FIELD_KEYS = (
    "name",
    "category",
    "price",
    "available",
    "is_available",
    "stock",
    "stock_quantity",
    "stock_count",
    "quantity",
    "variants",
    "variant",
    "promo",
    "promotion",
    "policy",
    "description",
)
_STOCK_KEYS = ("stock", "stock_quantity", "stock_count", "quantity", "qty")
_AVAILABLE_KEYS = ("available", "is_available", "is_active")


def _summary_counts(summary: str | None) -> dict[str, int]:
    counts: dict[str, int] = {}
    for quantity, name in _SUMMARY_ITEM.findall(summary or ""):
        clean_name = " ".join(name.strip().split())
        if clean_name:
            counts[clean_name] = counts.get(clean_name, 0) + int(quantity)
    return counts


def _normalize_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    normalized = "".join(char for char in normalized if not unicodedata.combining(char))
    normalized = normalized.lower()
    normalized = re.sub(r"[^a-z0-9]+", " ", normalized)
    return " ".join(normalized.split())


def _menu_name(menu: dict[str, Any]) -> str:
    value = menu.get("name")
    return value.strip() if isinstance(value, str) else ""


def _menu_field(menu: dict[str, Any], keys: tuple[str, ...]) -> Any:
    for key in keys:
        if key in menu and menu[key] is not None:
            return menu[key]
    return None


def _menu_context(menu: dict[str, Any]) -> dict[str, Any] | None:
    name = _menu_name(menu)
    if not name:
        return None

    result: dict[str, Any] = {
        "name": name[:100],
        "category": str(menu.get("category") or "")[:60],
        "price": menu.get("price"),
        "available": _menu_field(menu, _AVAILABLE_KEYS),
    }
    for key in _MENU_FIELD_KEYS:
        if key in ("name", "category", "price", "available", "is_available"):
            continue
        value = menu.get(key)
        if value is not None:
            result[key] = value
    return result


def _merge_menu_context(
    menus: list[dict[str, Any]],
    database_tables: dict[str, list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    merged: dict[str, dict[str, Any]] = {}
    for menu in menus:
        context = _menu_context(menu)
        if context:
            merged[_normalize_text(context["name"])] = context

    table_menus = database_tables.get("menus", [])
    for menu in table_menus:
        context = _menu_context(menu)
        if not context:
            continue
        key = _normalize_text(context["name"])
        if key in merged:
            for field, value in context.items():
                if value is not None and (field not in merged[key] or merged[key][field] is None):
                    merged[key][field] = value
        else:
            merged[key] = context
    return list(merged.values())


def _is_product_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return any(cue in normalized for cue in _PRODUCT_CUES)


def _is_analytics_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return any(cue in normalized for cue in _ANALYTICS_CUES)


def _is_ready_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return any(cue in normalized for cue in _READY_CUES)


def _parse_stock(menu: dict[str, Any]) -> float | None:
    value = _menu_field(menu, _STOCK_KEYS)
    if isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _is_ready(menu: dict[str, Any]) -> bool:
    stock = _parse_stock(menu)
    if stock is not None:
        return stock > 0
    available = _menu_field(menu, _AVAILABLE_KEYS)
    if isinstance(available, bool):
        return available
    if isinstance(available, (int, float)):
        return available > 0
    return False


def _product_terms(question: str) -> str:
    normalized = _normalize_text(question)
    terms = [
        word
        for word in normalized.split()
        if word not in _STOP_WORDS
        and word not in {"harga", "stok", "ready", "tersedia", "promo", "diskon", "varian", "kebijakan"}
    ]
    return " ".join(terms)


def _match_score(query: str, name: str) -> float:
    normalized_query = _normalize_text(query)
    normalized_name = _normalize_text(name)
    if not normalized_query or not normalized_name:
        return 0.0
    if normalized_query == normalized_name:
        return 1.0

    query_tokens = set(normalized_query.split())
    name_tokens = set(normalized_name.split())
    token_overlap = len(query_tokens & name_tokens) / max(1, len(name_tokens))
    sequence = SequenceMatcher(None, normalized_query, normalized_name).ratio()
    containment = (
        0.85
        if normalized_query in normalized_name or normalized_name in normalized_query
        else 0.0
    )
    return max(sequence, token_overlap, containment)


def _select_menus(question: str, menus: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if _is_ready_question(question):
        return sorted(
            (menu for menu in menus if _is_ready(menu)),
            key=lambda item: _menu_name(item).lower(),
        )

    product_terms = _product_terms(question)
    if not product_terms:
        return menus

    scored = [
        (_match_score(product_terms, _menu_name(menu)), menu)
        for menu in menus
    ]
    scored = [(score, menu) for score, menu in scored if score >= 0.75]
    scored.sort(key=lambda item: (-item[0], _menu_name(item[1]).lower()))
    return [menu for _, menu in scored[:3]]


def _retrieve_context(
    question: str,
    context: dict[str, Any],
    history: list[dict[str, str]] | None = None,
) -> tuple[dict[str, Any], int]:
    history_query = ""
    if history:
        for turn in reversed(history):
            if turn.get("role") == "user":
                history_query = turn.get("text", "")
                break
    follows_product_history = (
        _is_product_question(history_query)
        and bool(_product_terms(question))
    )
    if (
        not (_is_product_question(question) or follows_product_history)
        or _is_analytics_question(question)
    ):
        return context, len(context.get("menus", []))

    if _is_ready_question(question) or _product_terms(question):
        retrieval_question = question
    else:
        retrieval_question = f"{history_query} {question}".strip()
    selected = _select_menus(retrieval_question, context.get("menus", []))
    retrieval_context = {
        "period": context["period"],
        "menus": selected,
        "catalog": context.get("menus", []),
        "retrieval": {
            "query": question,
            "count": len(selected),
            "source": "catalog",
        },
    }
    return retrieval_context, len(selected)


def _format_price(value: Any) -> str:
    try:
        number = float(value)
        if number.is_integer():
            return f"Rp{int(number):,}".replace(",", ".")
        return f"Rp{number:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    except (TypeError, ValueError):
        return "harga tidak tersedia"


def _format_stock(menu: dict[str, Any]) -> str:
    stock = _parse_stock(menu)
    if stock is None:
        return ""
    stock_text = str(int(stock)) if stock.is_integer() else str(stock)
    return f"stok {stock_text}"


def _format_menu_answer(question: str, menus: list[dict[str, Any]]) -> str:
    if _is_ready_question(question):
        lines = ["Menu yang ready saat ini:"]
        for menu in menus:
            detail = f"{_menu_name(menu)}: {_format_price(menu.get('price'))}"
            stock = _format_stock(menu)
            if stock:
                detail += f" ({stock})"
            lines.append(f"- {detail}")
        if len(lines) == 1:
            return "Tidak ada menu yang sedang ready berdasarkan data yang tersedia."
        return "\n".join(lines)

    menu = menus[0]
    name = _menu_name(menu)
    normalized = _normalize_text(question)
    if "harga" in normalized:
        return f"{name} harganya {_format_price(menu.get('price'))}."
    if "stok" in normalized:
        stock = _format_stock(menu)
        return f"{name} saat ini {stock}." if stock else f"Stok {name} tidak tersedia di data."
    if "promo" in normalized or "diskon" in normalized:
        promo = menu.get("promo") or menu.get("promotion")
        return f"Promo untuk {name}: {promo}" if promo else f"Tidak ada promo untuk {name} di data."
    return f"{name}: {_format_price(menu.get('price'))}."


def _closest_names(query: str, menus: list[dict[str, Any]]) -> list[str]:
    product_terms = _product_terms(query)
    scored = [
        (_match_score(product_terms, _menu_name(menu)), _menu_name(menu))
        for menu in menus
    ]
    scored.sort(key=lambda item: (-item[0], item[1].lower()))
    return [name for score, name in scored[:3] if score >= 0.35]


def fallback_assist(
    question: str,
    context: dict[str, Any] | None = None,
) -> dict[str, object]:
    menus = (context or {}).get("menus", [])
    catalog = (context or {}).get("catalog", menus)
    normalized = _normalize_text(question)
    product_cues = ("harga", "stok", "ready", "tersedia", "produk", "menu", "promo", "diskon", "varian", "kebijakan")

    if any(cue in normalized for cue in product_cues):
        selected = _select_menus(question, menus)
        if selected:
            answer = _format_menu_answer(question, selected)
        else:
            suggestions = _closest_names(question, catalog)
            query = _product_terms(question) or "produk tersebut"
            answer = f"Aku tidak menemukan produk '{query}'."
            if suggestions:
                answer += f" Maksudmu salah satu dari: {', '.join(suggestions)}?"
            else:
                answer += " Data produk yang tersedia tidak memuat nama tersebut."
        return {
            "answer": answer,
            "intent": "tanya_produk",
            "confidence": 0.68,
            "alasan": "Pertanyaan berkaitan dengan informasi produk.",
            "rute": "rag",
        }

    complaint_cues = ("rusak", "cacat", "kecewa", "marah", "komplain", "keluhan", "belum sampai", "minta refund", "mau retur")
    order_cues = ("pesanan", "status", "pembayaran", "pengiriman", "batal", "ubah", "checkout", "cekout")
    if any(cue in normalized for cue in complaint_cues):
        return {
            "answer": "Catat masalah, nomor pesanan, waktu kejadian, dan bukti yang tersedia, lalu teruskan ke pemilik usaha.",
            "intent": "keluhan",
            "confidence": 0.72,
            "alasan": "Pertanyaan berisi tanda masalah atau ketidakpuasan.",
            "rute": "pemilik_usaha",
        }
    if any(cue in normalized for cue in order_cues):
        return {
            "answer": "Periksa nomor pesanan, status pembayaran, dan status pengiriman untuk menentukan langkah berikutnya.",
            "intent": "pemesanan",
            "confidence": 0.68,
            "alasan": "Pertanyaan berkaitan dengan aktivitas pesanan.",
            "rute": "alur_pemesanan",
        }
    return {
        "answer": "Saya hanya dapat membantu informasi produk, stok, promo, kebijakan, dan ringkasan penjualan usaha.",
        "intent": "lainnya",
        "confidence": 0.4,
        "alasan": "Pertanyaan berada di luar lingkup bantuan admin.",
        "rute": "fallback",
    }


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
    ) -> tuple[dict[str, Any], date, date]:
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

        menu_context = _merge_menu_context(menus, database_tables)
        if len(menu_context) > 100:
            menu_context = menu_context[:100]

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

        available_days = [
            day
            for day, transactions in zip(dates, transactions_by_day)
            if any(
                isinstance(tx, dict) and tx.get("status", "SELESAI") == "SELESAI"
                for tx in transactions
            )
        ]
        context = {
            "period": {"start": start.isoformat(), "end": today.isoformat(), "days": days},
            "available_data_range": {
                "start": min(available_days).isoformat() if available_days else None,
                "end": max(available_days).isoformat() if available_days else None,
                "note": "Jika kosong, tidak ada transaksi selesai pada periode tersebut.",
            },
            "menus": menu_context,
            "database_tables": {
                table: rows[:50]
                for table, rows in database_tables.items()
            },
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
        history: list[dict[str, str]] | None = None,
    ) -> dict[str, object]:
        started = time.perf_counter()
        context, _, _ = await self._build_context(days, as_of)
        retrieval_context, retrieval_count = _retrieve_context(question, context, history)
        fallback_reason: str | None = None
        finish_reason: str | None = None
        usage_metadata: dict[str, object] | None = None

        if _is_product_question(question) and not _is_analytics_question(question) and retrieval_count == 0:
            result = fallback_assist(question, retrieval_context)
            fallback_reason = "no_relevant_product"
            source = "fallback"
            warning = None
        else:
            try:
                result = await self._gemini.assist(question, retrieval_context, history)
                finish_reason = result.pop("_finish_reason", None)
                usage_metadata = result.pop("_usage_metadata", None)
                source = "gemini"
                warning = None
            except GeminiApiError as exc:
                result = fallback_assist(question, retrieval_context)
                fallback_reason = exc.fallback_reason
                source = "fallback"
                warning = f"Gemini tidak tersedia ({exc.message}); jawaban fallback digunakan."

        result["source"] = source
        result["data_period"] = context["period"]
        if warning:
            result["warning"] = warning

        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        log.info(
            "chat_request",
            extra={
                "chat_question": question[:200],
                "chat_intent": result.get("intent"),
                "chat_confidence": result.get("confidence"),
                "chat_retrieval_count": retrieval_count,
                "chat_fallback_reason": fallback_reason,
                "chat_finish_reason": finish_reason,
                "chat_latency_ms": latency_ms,
                "chat_token_usage": usage_metadata,
            },
        )
        return result
