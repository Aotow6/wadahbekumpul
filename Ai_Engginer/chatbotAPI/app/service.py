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
_ANALYTICS_CUES = (
    "penjualan",
    "transaksi",
    "omzet",
    "omset",
    "pendapatan",
    "penghasilan",
    "bersih",
    "laba",
    "keuntungan",
    "profit",
    "laris",
)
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
_MONTH_NAMES = {
    "januari": 1,
    "februari": 2,
    "maret": 3,
    "april": 4,
    "mei": 5,
    "juni": 6,
    "juli": 7,
    "agustus": 8,
    "september": 9,
    "oktober": 10,
    "november": 11,
    "desember": 12,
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
    "hpp",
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
    normalized = normalized.replace("ayng", "yang")
    normalized = normalized.replace("tranksaksi", "transaksi")
    normalized = normalized.replace("transkasi", "transaksi")
    normalized = normalized.replace("tranksaksi", "transaksi")
    normalized = normalized.replace("akhir2", "akhir akhir")
    normalized = normalized.replace("akhir 2", "akhir akhir")
    normalized = normalized.replace("kemaren", "kemarin")
    normalized = normalized.replace("oaling", "paling")
    normalized = normalized.replace("besqar", "besar")
    normalized = normalized.replace("sering dibeli", "paling sering dibeli")
    normalized = normalized.replace("omset", "omzet")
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

    table_menus = [
        *database_tables.get("menus", []),
        *database_tables.get("v_menu_costing", []),
    ]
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


def _is_sold_out_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return "habis" in normalized or "tidak tersedia" in normalized


def _is_menu_list_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return (
        "menu" in normalized
        and (
            "lihat" in normalized
            or "daftar" in normalized
            or "semua" in normalized
            or "apa saja" in normalized
            or "kita" in normalized
        )
    )


def _is_generic_product_detail_question(question: str) -> bool:
    normalized = _normalize_text(question)
    return (
        normalized.strip() in {"varian", "promo", "kebijakan", "stok"}
        or (
            "kebijakan" in normalized
            and ("promo" in normalized or "gimana" in normalized)
        )
    )


def _format_rupiah(value: object) -> str:
    try:
        return f"Rp{float(value):,.0f}".replace(",", ".")
    except (TypeError, ValueError):
        return "belum tersedia"


def _number(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _base_menu_name(name: str) -> str:
    return re.sub(r"\s*\([^)]*\)\s*$", "", name).strip().lower()


def _sales_rankings(context: dict[str, Any]) -> list[tuple[str, int]]:
    items = context.get("sales_summary", {}).get("units_sold_by_menu", [])
    totals: dict[str, int] = {}
    display_names: dict[str, str] = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        name = item.get("menu")
        quantity = item.get("units_sold")
        if not isinstance(name, str):
            continue
        try:
            quantity_value = int(quantity)
        except (TypeError, ValueError):
            continue
        base_name = _base_menu_name(name)
        totals[base_name] = totals.get(base_name, 0) + quantity_value
        display_names.setdefault(base_name, name)
    rankings = sorted(
        ((display_names[name], quantity) for name, quantity in totals.items()),
        key=lambda item: (-item[1], item[0].lower()),
    )
    if rankings:
        return rankings

    database_tables = context.get("database_tables", {})
    transaction_status = {
        str(row.get("id")): row.get("status", "SELESAI")
        for row in database_tables.get("transactions", [])
        if isinstance(row, dict) and row.get("id") is not None
    }
    menu_names = {
        str(row.get("id")): row.get("name")
        for row in database_tables.get("menus", [])
        if isinstance(row, dict) and row.get("id") is not None
    }
    fallback_totals: dict[str, int] = {}
    fallback_names: dict[str, str] = {}
    for row in database_tables.get("transaction_items", []):
        if not isinstance(row, dict):
            continue
        transaction_id = str(row.get("transaction_id"))
        if transaction_status.get(transaction_id, "SELESAI") != "SELESAI":
            continue
        menu_id = str(row.get("menu_id"))
        name = menu_names.get(menu_id)
        quantity = _number(row.get("qty"))
        if not isinstance(name, str) or quantity is None:
            continue
        base_name = _base_menu_name(name)
        fallback_totals[base_name] = fallback_totals.get(base_name, 0) + int(quantity)
        fallback_names.setdefault(base_name, name)
    return sorted(
        (
            (fallback_names[name], quantity)
            for name, quantity in fallback_totals.items()
        ),
        key=lambda item: (-item[1], item[0].lower()),
    )


def _margin_rankings(context: dict[str, Any]) -> list[tuple[str, float, float]]:
    rankings = []
    for menu in context.get("menus", []):
        name = _menu_name(menu)
        price = menu.get("price")
        hpp = menu.get("hpp")
        price_value = _number(price)
        hpp_value = _number(hpp)
        if price_value is None or hpp_value is None:
            continue
        margin = price_value - hpp_value
        percentage = margin / price_value * 100 if price_value > 0 else 0.0
        rankings.append((name, margin, percentage))
    return sorted(
        rankings,
        key=lambda item: (-item[1], item[0].lower()),
    )


def _top_sales_answer(context: dict[str, Any]) -> str | None:
    rankings = _sales_rankings(context)
    if not rankings:
        return None
    top = rankings[:3]
    rows = ", ".join(f"{name} ({quantity} unit)" for name, quantity in top)
    return f"Menu paling sering dibeli pada periode ini: {rows}."


def _top_margin_answer(context: dict[str, Any]) -> str | None:
    rankings = _margin_rankings(context)
    if not rankings:
        return None
    top = rankings[:3]
    rows = ", ".join(
        f"{name} ({_format_rupiah(margin)}, {percentage:.1f}%)"
        for name, margin, percentage in top
    )
    return f"Menu dengan margin terbesar: {rows}."


def _question_period(
    normalized: str,
    period_start: str,
    period_end: str,
) -> tuple[date, date]:
    start = date.fromisoformat(period_start)
    end = date.fromisoformat(period_end)

    if "kemarin" in normalized:
        day = end - timedelta(days=1)
        return day, day
    if "hari ini" in normalized:
        return end, end

    month_match = re.search(r"(\d+)\s+bulan", normalized)
    if month_match:
        months = int(month_match.group(1))
        month_index = end.year * 12 + end.month - months
        first = date(month_index // 12, month_index % 12 + 1, 1)
        return first, end

    day_match = re.search(r"(\d+)\s+hari", normalized)
    if day_match:
        days = int(day_match.group(1))
        return max(start, end - timedelta(days=days - 1)), end

    if "akhir akhir" in normalized:
        return max(start, end - timedelta(days=29)), end

    if "bulan ini" in normalized:
        return end.replace(day=1), end

    for name, month in _MONTH_NAMES.items():
        if re.search(rf"\b{re.escape(name)}\b", normalized):
            year = end.year
            if month > end.month:
                year -= 1
            month_start = date(year, month, 1)
            if month == 12:
                next_month = date(year + 1, 1, 1)
            else:
                next_month = date(year, month + 1, 1)
            month_end = min(end, next_month - timedelta(days=1))
            return max(start, month_start), month_end

    return start, end


def _period_rows(
    context: dict[str, Any],
    table: str,
    start: date,
    end: date,
    date_field: str = "day",
) -> list[dict[str, Any]]:
    rows = (
        context.get("daily_summary", [])
        if table == "v_daily_summary"
        else context.get("database_tables", {}).get(table, [])
    )
    if not rows:
        rows = context.get("database_tables", {}).get(table, [])

    result = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_day = row.get(date_field)
        if raw_day is None:
            continue
        try:
            row_day = date.fromisoformat(str(raw_day)[:10])
        except ValueError:
            continue
        if start <= row_day <= end:
            result.append(row)
    return result


def _sum_field(
    context: dict[str, Any],
    table: str,
    field: str,
    start: date,
    end: date,
) -> float:
    total = 0.0
    for row in _period_rows(context, table, start, end):
        try:
            total += float(row.get(field) or 0)
        except (TypeError, ValueError):
            continue
    return total


def _top_staff_answer(
    context: dict[str, Any],
    start: date,
    end: date,
) -> str:
    rows = _period_rows(
        context,
        "v_transaction_totals",
        start,
        end,
        date_field="occurred_at",
    )
    totals: dict[str, int] = {}
    names: dict[str, str] = {}
    for row in rows:
        if row.get("status", "SELESAI") != "SELESAI":
            continue
        staff_id = row.get("staff_id")
        if staff_id is None:
            continue
        key = str(staff_id)
        totals[key] = totals.get(key, 0) + 1
        staff_name = row.get("staff_name")
        if isinstance(staff_name, str) and staff_name.strip() and staff_name != "[REDACTED]":
            names[key] = staff_name.strip()

    if not totals:
        return "Belum ada data transaksi staff pada periode tersebut."
    staff_id, count = max(totals.items(), key=lambda item: item[1])
    label = names.get(staff_id, f"Staff ID {staff_id}")
    return f"{label} melakukan transaksi terbanyak pada periode ini: {count} transaksi."


def _analytics_answer_for(question: str, context: dict[str, Any]) -> str | None:
    normalized = _normalize_text(question)
    period_start = context["period"]["start"]
    period_end = context["period"]["end"]
    start, end = _question_period(normalized, period_start, period_end)

    if "siapa" in normalized and "transaksi" in normalized:
        return _top_staff_answer(context, start, end)

    rows = _period_rows(context, "v_daily_summary", start, end)
    if not rows:
        return (
            f"Belum ada data ringkasan penjualan pada periode "
            f"{start.isoformat()} sampai {end.isoformat()}."
        )
    transaction_count = sum(int(row.get("transactions") or 0) for row in rows)
    cups = sum(int(row.get("cups") or 0) for row in rows)
    sales = sum(float(row.get("sales") or 0) for row in rows)

    if "penghasilan" in normalized or "bersih" in normalized:
        net = _sum_field(context, "v_daily_summary", "profit_loss", start, end)
        if net == 0:
            net = _sum_field(context, "v_daily_summary", "gross_profit", start, end)
        return (
            f"Penghasilan bersih pada periode {start.isoformat()} sampai "
            f"{end.isoformat()} adalah {_format_rupiah(net)}."
        )

    if "omzet" in normalized or "pendapatan" in normalized:
        return (
            f"Omzet pada periode {start.isoformat()} sampai {end.isoformat()} "
            f"adalah {_format_rupiah(sales)}."
        )

    if "penjualan" in normalized:
        return (
            f"Penjualan pada periode {start.isoformat()} sampai {end.isoformat()} "
            f"mencapai {cups} unit dari {transaction_count} transaksi "
            f"dengan omzet {_format_rupiah(sales)}."
        )

    if "transaksi" in normalized:
        if re.search(r"\d+\s+bulan", normalized):
            monthly = []
            for row in rows:
                month = str(row.get("day", ""))[:7]
                if month and not any(item[0] == month for item in monthly):
                    monthly.append((month, 0))
                for index, (item_month, count) in enumerate(monthly):
                    if item_month == month:
                        monthly[index] = (
                            month,
                            count + int(row.get("transactions") or 0),
                        )
                        break
            breakdown = ", ".join(
                f"{month}: {count} transaksi"
                for month, count in sorted(monthly)
            )
            return (
                f"Pada periode {start.isoformat()} sampai {end.isoformat()} "
                f"terjadi {transaction_count} transaksi."
                + (f" Rincian bulanan: {breakdown}." if breakdown else "")
            )
        return (
            f"Pada periode {start.isoformat()} sampai {end.isoformat()} "
            f"terjadi {transaction_count} transaksi selesai."
        )

    return None


def data_answer_for(question: str, context: dict[str, Any]) -> str | None:
    computed_answer = context.get("computed_answer")
    if isinstance(computed_answer, str) and computed_answer.strip():
        return computed_answer

    normalized = _normalize_text(question)

    if _is_analytics_question(question):
        return _analytics_answer_for(question, context)

    if "hallo" in normalized or "halo" in normalized or "hai" in normalized:
        return (
            "Halo! Saya siap membantu informasi produk, stok, promo, kebijakan, "
            "dan ringkasan penjualan usaha."
        )

    if "bantu" in normalized and ("apa" in normalized or "aja" in normalized):
        return (
            "Saya bisa membantu cek menu, harga, stok, varian, promo, kebijakan, "
            "serta ringkasan penjualan dan transaksi usaha."
        )

    menus = context.get("menus", [])

    wants_sales_ranking = (
        "paling sering dibeli" in normalized
        or "paling banyak dibeli" in normalized
        or "paling laris" in normalized
        or "paling sering dipesan" in normalized
    )
    wants_margin_ranking = (
        "margin" in normalized
        or "paling untung" in normalized
        or "paling menguntungkan" in normalized
        or "keuntungan terbesar" in normalized
    )
    if wants_sales_ranking or wants_margin_ranking:
        answers = []
        if wants_sales_ranking:
            sales_answer = _top_sales_answer(context)
            if sales_answer:
                answers.append(sales_answer)
        if wants_margin_ranking:
            margin_answer = _top_margin_answer(context)
            if margin_answer:
                answers.append(margin_answer)
        if answers:
            return "\n".join(answers)
        return "Belum ada data penjualan atau HPP yang cukup untuk menentukan ranking menu."

    price_match = re.search(r"(\d[\d.]*(?:\s+\d{3})?)", normalized)
    if price_match and "harga" in normalized:
        threshold = float(
            price_match.group(1).replace(".", "").replace(" ", "")
        )
        above = [
            menu
            for menu in menus
            if _number(menu.get("price")) is not None
            and _number(menu.get("price")) > threshold
        ]
        below = [
            menu
            for menu in menus
            if _number(menu.get("price")) is not None
            and _number(menu.get("price")) < threshold
        ]
        above_text = ", ".join(
            f"{_menu_name(menu)} ({_format_price(menu.get('price'))})"
            for menu in above
        )
        below_text = ", ".join(
            f"{_menu_name(menu)} ({_format_price(menu.get('price'))})"
            for menu in below
        )
        if "diatas" in normalized or "atas" in normalized:
            if "dibawah" in normalized or "bawah" in normalized:
                return (
                    f"Menu di atas {_format_rupiah(threshold)}: {above_text or 'tidak ada'}.\n"
                    f"Menu di bawah {_format_rupiah(threshold)}: {below_text or 'tidak ada'}."
                )
            return f"Menu di atas {_format_rupiah(threshold)}: {above_text or 'tidak ada'}."
        if "dibawah" in normalized or "bawah" in normalized:
            return f"Menu di bawah {_format_rupiah(threshold)}: {below_text or 'tidak ada'}."

    if "saran" in normalized and "promo" in normalized:
        sales_answer = _top_sales_answer(context)
        margin_answer = _top_margin_answer(context)
        candidates = []
        if sales_answer:
            candidates.append(sales_answer)
        if margin_answer:
            candidates.append(margin_answer)
        if candidates:
            return (
                "Data promo aktif belum tersedia. Berdasarkan penjualan dan margin, "
                "kandidat promo yang bisa dipertimbangkan:\n"
                + "\n".join(candidates)
            )
        return "Data promo aktif dan data penjualan/HPP belum cukup untuk memberi saran promo."

    if _is_ready_question(question):
        rows = [
            f"{_menu_name(menu)}: {_format_price(menu.get('price'))}"
            for menu in menus
            if _is_ready(menu)
        ]
        if rows:
            return "Menu yang ready saat ini:\n- " + "\n- ".join(rows)
        return "Tidak ada menu yang ready berdasarkan data yang tersedia."

    if _is_menu_list_question(question):
        rows = []
        for menu in menus:
            name = _menu_name(menu)
            status = "ready" if _is_ready(menu) else "habis"
            rows.append(f"{name}: {_format_price(menu.get('price'))} ({status})")
        if rows:
            return "Menu yang tersedia saat ini:\n- " + "\n- ".join(rows)
        return "Belum ada data menu pada katalog."

    if _is_sold_out_question(question):
        names = [
            _menu_name(menu)
            for menu in menus
            if not _is_ready(menu)
        ]
        if names:
            return "Menu yang sedang habis: " + ", ".join(names) + "."
        return "Tidak ada menu habis berdasarkan data yang tersedia."

    if "varian" in normalized:
        rows = []
        for menu in menus:
            variants = menu.get("variants") or menu.get("variant")
            if variants:
                rows.append(f"{_menu_name(menu)}: {variants}")
        if rows:
            return "Varian produk yang tersedia:\n- " + "\n- ".join(rows)
        return "Data varian produk belum tersedia pada katalog."

    if "promo" in normalized or "kebijakan" in normalized:
        rows = []
        for menu in menus:
            promo = menu.get("promo") or menu.get("promotion")
            policy = menu.get("policy")
            detail = promo or policy
            if detail:
                rows.append(f"{_menu_name(menu)}: {detail}")
        if rows:
            return "Data promo/kebijakan yang tersedia:\n- " + "\n- ".join(rows)
        return "Data promo atau kebijakan belum tersedia pada katalog."

    return None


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

    if _is_sold_out_question(question):
        selected = [
            menu
            for menu in context.get("menus", [])
            if not _is_ready(menu)
        ]
    elif _is_ready_question(question):
        retrieval_question = question
        selected = _select_menus(retrieval_question, context.get("menus", []))
    elif _is_menu_list_question(question) or _is_generic_product_detail_question(question):
        selected = context.get("menus", [])
    elif _product_terms(question):
        retrieval_question = question
        selected = _select_menus(retrieval_question, context.get("menus", []))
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


def _compact_gemini_context(
    retrieval_context: dict[str, Any],
) -> dict[str, Any]:
    return {
        "period": retrieval_context.get("period"),
        "menus": retrieval_context.get("menus", [])[:15],
        "retrieval": retrieval_context.get("retrieval"),
    }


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
    data_answer = data_answer_for(question, context or {})
    if data_answer:
        intent = "tanya_produk" if _is_product_question(question) or _is_analytics_question(question) else "lainnya"
        route = "rag" if intent == "tanya_produk" else "fallback"
        return {
            "answer": data_answer,
            "intent": intent,
            "confidence": 0.95 if intent == "tanya_produk" else 0.9,
            "alasan": "Pertanyaan dijawab dari ringkasan data yang tersedia.",
            "rute": route,
        }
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
        self._local_answer_cache: dict[
            tuple[str, int, str],
            tuple[float, dict[str, object]],
        ] = {}

    def _cache_key(
        self,
        question: str,
        days: int,
        as_of: date | None,
    ) -> tuple[str, int, str]:
        timezone = ZoneInfo(self._settings.timezone)
        key_date = as_of or datetime.now(timezone).date()
        return (_normalize_text(question), days, key_date.isoformat())

    def _cached_local_answer(
        self,
        key: tuple[str, int, str],
    ) -> dict[str, object] | None:
        entry = self._local_answer_cache.get(key)
        if entry is None:
            return None
        cached_at, result = entry
        if time.monotonic() - cached_at > self._settings.local_answer_cache_ttl:
            self._local_answer_cache.pop(key, None)
            return None
        return result.copy()

    def _store_local_answer(
        self,
        key: tuple[str, int, str],
        result: dict[str, object],
    ) -> None:
        self._local_answer_cache[key] = (time.monotonic(), result.copy())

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
        total_sales = 0.0
        total_cups = 0
        monthly_sales: dict[str, dict[str, object]] = {}
        daily_metrics: dict[str, dict[str, object]] = {}
        for day, transactions in zip(dates, transactions_by_day):
            month = day.strftime("%Y-%m")
            month_summary = monthly_sales.setdefault(
                month,
                {
                    "completed_transactions": 0,
                    "units_sold_by_menu": {},
                    "sales": 0.0,
                    "cups": 0,
                },
            )
            day_summary = daily_metrics.setdefault(
                day.isoformat(),
                {
                    "day": day.isoformat(),
                    "transactions": 0,
                    "sales": 0.0,
                    "cups": 0,
                },
            )
            month_units = month_summary["units_sold_by_menu"]
            assert isinstance(month_units, dict)
            for transaction in transactions:
                if not isinstance(transaction, dict):
                    continue
                if transaction.get("status", "SELESAI") != "SELESAI":
                    continue
                completed_transactions += 1
                day_summary["transactions"] = int(day_summary["transactions"]) + 1
                month_summary["completed_transactions"] = (
                    int(month_summary["completed_transactions"]) + 1
                )
                transaction_sales = 0.0
                for key in ("total_amount", "sales", "grand_total", "total"):
                    value = transaction.get(key)
                    if value is not None:
                        try:
                            transaction_sales = float(value)
                        except (TypeError, ValueError):
                            transaction_sales = 0.0
                        break
                transaction_cups = 0
                for key in ("cups", "quantity", "qty"):
                    value = transaction.get(key)
                    if value is not None:
                        try:
                            transaction_cups = int(value)
                        except (TypeError, ValueError):
                            transaction_cups = 0
                        break
                total_sales += transaction_sales
                total_cups += transaction_cups
                day_summary["sales"] = float(day_summary["sales"]) + transaction_sales
                day_summary["cups"] = int(day_summary["cups"]) + transaction_cups
                month_summary["sales"] = float(month_summary["sales"]) + transaction_sales
                month_summary["cups"] = int(month_summary["cups"]) + transaction_cups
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
        database_daily = database_tables.get("v_daily_summary", [])
        context = {
            "period": {"start": start.isoformat(), "end": today.isoformat(), "days": days},
            "available_data_range": {
                "start": min(available_days).isoformat() if available_days else None,
                "end": max(available_days).isoformat() if available_days else None,
                "note": "Jika kosong, tidak ada transaksi selesai pada periode tersebut.",
            },
            "menus": menu_context,
            "daily_summary": database_daily or list(daily_metrics.values()),
            "database_tables": {
                table: rows[
                    :5000
                    if table in ("menus", "transactions", "transaction_items")
                    else 50
                ]
                for table, rows in database_tables.items()
            },
            "sales_summary": {
                "completed_transactions": completed_transactions,
                "sales": total_sales,
                "cups": total_cups,
                "units_sold_by_menu": [
                    {"menu": name, "units_sold": count}
                    for name, count in sorted(units_sold.items(), key=lambda item: (-item[1], item[0]))[:100]
                ],
            },
            "monthly_summary": [
                {
                    "month": month,
                    "completed_transactions": summary["completed_transactions"],
                    "sales": summary["sales"],
                    "cups": summary["cups"],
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
        cache_key = self._cache_key(question, days, as_of)
        cached = self._cached_local_answer(cache_key)
        if cached is not None:
            log.info(
                "chat_request",
                extra={
                    "chat_question": question[:200],
                    "chat_intent": cached.get("intent"),
                    "chat_confidence": cached.get("confidence"),
                    "chat_retrieval_count": 0,
                    "chat_fallback_reason": None,
                    "chat_finish_reason": None,
                    "chat_latency_ms": round(
                        (time.perf_counter() - started) * 1000,
                        2,
                    ),
                    "chat_token_usage": None,
                    "chat_cache_hit": True,
                },
            )
            return cached

        context, _, _ = await self._build_context(days, as_of)
        computed_answer = data_answer_for(question, context)
        retrieval_context, retrieval_count = _retrieve_context(question, context, history)
        if computed_answer:
            retrieval_context["computed_answer"] = computed_answer
        fallback_reason: str | None = None
        finish_reason: str | None = None
        usage_metadata: dict[str, object] | None = None
        retry_count = 0
        http_status: int | None = None

        if computed_answer:
            result = {
                "answer": computed_answer,
                "intent": (
                    "tanya_produk"
                    if _is_product_question(question) or _is_analytics_question(question)
                    else "lainnya"
                ),
                "confidence": 0.95,
                "alasan": "Pertanyaan dijawab dari data yang tersedia.",
                "rute": (
                    "rag"
                    if _is_product_question(question) or _is_analytics_question(question)
                    else "fallback"
                ),
                "source": "local",
                "data_period": context["period"],
            }
            self._store_local_answer(cache_key, result)
            log.info(
                "chat_request",
                extra={
                    "chat_question": question[:200],
                    "chat_intent": result.get("intent"),
                    "chat_confidence": result.get("confidence"),
                    "chat_retrieval_count": retrieval_count,
                    "chat_fallback_reason": None,
                    "chat_finish_reason": None,
                    "chat_latency_ms": round(
                        (time.perf_counter() - started) * 1000,
                        2,
                    ),
                    "chat_token_usage": None,
                    "chat_cache_hit": False,
                },
            )
            source = "local"
            warning = None
        elif _is_product_question(question) and not _is_analytics_question(question) and retrieval_count == 0:
            result = fallback_assist(question, retrieval_context)
            fallback_reason = "no_relevant_product"
            source = "fallback"
            warning = None
        else:
            try:
                gemini_context = _compact_gemini_context(retrieval_context)
                result = await self._gemini.assist(
                    question,
                    gemini_context,
                    history,
                )
                finish_reason = result.pop("_finish_reason", None)
                usage_metadata = result.pop("_usage_metadata", None)
                if computed_answer:
                    result["answer"] = computed_answer
                    if _is_analytics_question(question) or _is_product_question(question):
                        result["intent"] = "tanya_produk"
                        result["confidence"] = 0.95
                        result["alasan"] = "Pertanyaan dijawab dari data yang tersedia."
                        result["rute"] = "rag"
                    else:
                        result["intent"] = "lainnya"
                        result["confidence"] = 0.9
                        result["alasan"] = "Pertanyaan umum dijawab secara langsung."
                        result["rute"] = "fallback"
                source = "gemini"
                warning = None
            except GeminiApiError as exc:
                result = fallback_assist(question, retrieval_context)
                fallback_reason = exc.fallback_reason
                retry_count = exc.retry_count
                http_status = exc.status_code
                source = "fallback"
                warning = f"Gemini tidak tersedia ({exc.message}); jawaban fallback digunakan."

        if computed_answer:
            return result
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
                "chat_cache_hit": False,
                "chat_retry_count": retry_count,
                "chat_http_status": http_status,
            },
        )
        return result
