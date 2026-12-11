from __future__ import annotations

import asyncio
import json
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .cafe import CafeClient
from .config import Settings
from .model import LocalIntentModel

_SUMMARY_ITEM = re.compile(r"(\d+)\s*[×xX]\s*(.+?)(?=,\s*\d+\s*[×xX]\s|$)", re.S)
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
_METRIC_CUES = {
    "omzet": ("omzet", "omset", "pendapatan", "revenue"),
    "keuntungan": ("keuntungan", "laba", "profit"),
    "kerugian": ("kerugian", "rugi", "loss"),
    "pengeluaran": ("pengeluaran", "expense", "biaya", "beban"),
    "penjualan": ("penjualan", "menjual", "sales"),
}


def _summary_counts(summary: str | None) -> dict[str, int]:
    counts: dict[str, int] = {}
    for quantity, name in _SUMMARY_ITEM.findall(summary or ""):
        clean_name = " ".join(name.strip().split())
        if clean_name:
            counts[clean_name] = counts.get(clean_name, 0) + int(quantity)
    return counts


def _format_rupiah(value: object) -> str:
    try:
        return f"Rp{float(value):,.0f}".replace(",", ".")
    except (TypeError, ValueError):
        return "belum tersedia"


class LocalChatService:
    def __init__(
        self,
        model: LocalIntentModel,
        cafe: CafeClient,
        settings: Settings,
    ) -> None:
        self._model = model
        self._cafe = cafe
        self._settings = settings

    async def reply(
        self,
        question: str,
        days: int,
        as_of: date | None = None,
    ) -> dict[str, object]:
        result = self._model.classify(question)
        if result["intent"] != "tanya_produk":
            return result

        context, _, _ = await self._build_context(days, as_of)
        data_answer = data_answer_for(question, context)
        if data_answer:
            result["answer"] = data_answer
        result["data_period"] = context["period"]
        return result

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
            "database_tables": database_tables,
            "sales_summary": {
                "completed_transactions": completed_transactions,
                "units_sold_by_menu": [
                    {"menu": name, "units_sold": count}
                    for name, count in sorted(
                        units_sold.items(),
                        key=lambda item: (-item[1], item[0]),
                    )[:100]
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


def data_answer_for(question: str, context: dict) -> str | None:
    normalized = f" {question.lower()} "
    sales = context["sales_summary"]
    menus = context["menus"]
    database_tables = context.get("database_tables", {})

    if "semua tabel" in normalized or "semua table" in normalized:
        names = sorted(database_tables)
        if names:
            return "Tabel yang tersedia: " + ", ".join(names) + "."
        return "Data tabel database belum tersedia."

    matching_table = next(
        (
            table_name
            for table_name in sorted(database_tables, key=len, reverse=True)
            if re.search(
                rf"\b{re.escape(table_name.replace('_', ' '))}\b",
                normalized,
            )
            or re.search(rf"\b{re.escape(table_name)}\b", normalized)
        ),
        None,
    )
    if matching_table:
        rows = database_tables[matching_table]
        if "berapa" in normalized or "jumlah" in normalized or "total" in normalized:
            return f"Tabel {matching_table} berisi {len(rows)} baris pada rentang data."
        columns = sorted(rows[0]) if rows else []
        preview = json.dumps(rows[:3], ensure_ascii=False)
        return (
            f"Tabel {matching_table} berisi {len(rows)} baris. "
            f"Kolom: {', '.join(columns) or 'tidak ada'}."
            f" Contoh data: {preview}"
        )

    analytics_answer = analytics_answer_for(question, context)
    if analytics_answer:
        return analytics_answer

    if any(cue in normalized for cue in ("paling banyak", "paling laris", "terlaris", "terjual")):
        top_items = sales["units_sold_by_menu"]
        if top_items:
            top = top_items[0]
            return (
                f"{top['menu']} paling banyak terjual pada periode ini "
                f"sebanyak {top['units_sold']} unit."
            )
        return "Belum ada data penjualan selesai pada periode ini."

    if "transaksi" in normalized:
        month = _question_month(normalized, context["period"]["end"])
        if month:
            summary = next(
                (item for item in context["monthly_summary"] if item["month"] == month),
                None,
            )
            count = summary["completed_transactions"] if summary else 0
            return f"Pada bulan {month}, terdapat {count} transaksi selesai."
        return (
            f"Pada periode ini terdapat {sales['completed_transactions']} "
            "transaksi selesai."
        )

    if "penjualan" in normalized and any(cue in normalized for cue in ("berapa", "jumlah", "total")):
        total = sum(item["units_sold"] for item in sales["units_sold_by_menu"])
        return f"Total penjualan pada periode ini adalah {total} unit."

    matching_menu = next(
        (menu for menu in menus if menu["name"].lower() in normalized),
        None,
    )
    if matching_menu and "harga" in normalized:
        return (
            f"Harga {matching_menu['name']} adalah "
            f"{_format_rupiah(matching_menu['price'])}."
        )

    if matching_menu and any(cue in normalized for cue in ("stok", "ready", "tersedia")):
        available = matching_menu["available"]
        if available is True:
            return f"{matching_menu['name']} saat ini tersedia."
        if available is False:
            return f"{matching_menu['name']} saat ini tidak tersedia."
        return f"Status ketersediaan {matching_menu['name']} belum tersedia."

    if "harga" in normalized:
        price_rows = [
            f"{menu['name']}: {_format_rupiah(menu['price'])}"
            for menu in menus
        ]
        if price_rows:
            return "Harga menu yang tersedia: " + "; ".join(price_rows) + "."
        return "Belum ada data harga menu yang tersedia."

    if any(cue in normalized for cue in ("stok", "ready", "tersedia")):
        availability_rows = []
        for menu in menus:
            available = menu["available"]
            if available is True:
                status = "tersedia"
            elif available is False:
                status = "tidak tersedia"
            else:
                status = "status belum tersedia"
            availability_rows.append(f"{menu['name']}: {status}")
        if availability_rows:
            return "Status ketersediaan menu: " + "; ".join(availability_rows) + "."
        return "Belum ada data ketersediaan menu."

    detail_cues = {
        "bahan": "bahan",
        "varian": "varian",
        "ukuran": "ukuran",
        "warna": "warna",
        "spesifikasi": "spesifikasi",
        "promo": "promo",
        "diskon": "diskon",
        "kebijakan": "kebijakan",
    }
    detail = next(
        (label for cue, label in detail_cues.items() if cue in normalized),
        None,
    )
    if detail:
        product_name = f" untuk {matching_menu['name']}" if matching_menu else ""
        return (
            f"Data {detail} produk{product_name} belum tersedia dari API kafe. "
            "Sebutkan nama produk atau konfirmasi detail ini kepada pemilik usaha."
        )

    if any(cue in normalized for cue in ("daftar menu", "menu apa", "semua menu")):
        names = [menu["name"] for menu in menus]
        if names:
            return "Menu yang tersedia di data: " + ", ".join(names) + "."
        return "Belum ada data menu pada periode ini."

    return None


def analytics_answer_for(question: str, context: dict) -> str | None:
    normalized = f" {question.lower()} "
    database_tables = context.get("database_tables", {})
    metric = next(
        (
            name
            for name, cues in _METRIC_CUES.items()
            if any(cue in normalized for cue in cues)
        ),
        None,
    )
    if not metric:
        return None

    period_start, period_end = _question_period(
        normalized,
        context["period"]["start"],
        context["period"]["end"],
    )
    if metric == "penjualan":
        if "siapa" in normalized:
            return _top_staff_answer(database_tables, period_start, period_end)
        if "di mana" in normalized or "dimana" in normalized:
            return "Data lokasi penjualan belum tersedia dalam tabel database."
        if "kapan" in normalized:
            return _top_day_answer(
                database_tables,
                period_start,
                period_end,
                "sales",
                "omzet",
            )
        if "mengapa" in normalized or "kenapa" in normalized:
            return _why_change_answer(
                database_tables,
                period_start,
                period_end,
                "sales",
                "penjualan",
            )
        return _sales_answer(database_tables, period_start, period_end)

    if metric == "omzet":
        if "siapa" in normalized:
            return _top_staff_answer(database_tables, period_start, period_end)
        if "di mana" in normalized or "dimana" in normalized:
            return "Data lokasi omzet belum tersedia dalam tabel database."
        if "kapan" in normalized:
            return _top_day_answer(
                database_tables,
                period_start,
                period_end,
                "sales",
                "omzet",
            )
        if "mengapa" in normalized or "kenapa" in normalized:
            return _why_change_answer(
                database_tables,
                period_start,
                period_end,
                "sales",
                "omzet",
            )
        return _sum_answer(
            database_tables,
            "v_daily_summary",
            "sales",
            period_start,
            period_end,
            "Omzet",
        )

    if metric == "keuntungan":
        if "kapan" in normalized:
            return _top_day_answer(
                database_tables,
                period_start,
                period_end,
                "gross_profit",
                "keuntungan",
            )
        if "mengapa" in normalized or "kenapa" in normalized:
            return _why_change_answer(
                database_tables,
                period_start,
                period_end,
                "gross_profit",
                "keuntungan",
            )
        return _sum_answer(
            database_tables,
            "v_daily_summary",
            "gross_profit",
            period_start,
            period_end,
            "Keuntungan kotor",
        )

    if metric == "kerugian":
        loss = _sum_field(
            database_tables,
            "v_daily_summary",
            "profit_loss",
            period_start,
            period_end,
        )
        loss_amount = max(0.0, -loss)
        if loss_amount == 0:
            return (
                f"Tidak ada kerugian pada periode "
                f"{period_start} sampai {period_end}; laba bersih adalah "
                f"{_format_rupiah(loss)}."
            )
        return (
            f"Kerugian pada periode {period_start} sampai {period_end} "
            f"adalah {_format_rupiah(loss_amount)}."
        )

    if metric == "pengeluaran":
        return _sum_answer(
            database_tables,
            "expenses",
            "amount",
            period_start,
            period_end,
            "Pengeluaran",
            status_field="status",
            active_status="AKTIF",
            date_field="spent_at",
        )

    return None


def _question_period(
    normalized: str,
    period_start: str,
    period_end: str,
) -> tuple[date, date]:
    end = date.fromisoformat(period_end)
    start = date.fromisoformat(period_start)

    if "bulan lalu" in normalized:
        previous_month_end = end.replace(day=1) - timedelta(days=1)
        return (
            previous_month_end.replace(day=1),
            previous_month_end,
        )
    if "bulan ini" in normalized:
        return end.replace(day=1), end
    if "kemarin" in normalized:
        yesterday = end - timedelta(days=1)
        return yesterday, yesterday
    if "hari ini" in normalized:
        return end, end
    if "minggu ini" in normalized:
        return end - timedelta(days=6), end

    question_month = _question_month(normalized, period_end)
    if question_month:
        year, month = (int(part) for part in question_month.split("-"))
        month_start = date(year, month, 1)
        if month == 12:
            month_end = date(year + 1, 1, 1) - timedelta(days=1)
        else:
            month_end = date(year, month + 1, 1) - timedelta(days=1)
        return max(month_start, start), min(month_end, end)

    return start, end


def _row_date(row: dict, date_field: str) -> date | None:
    value = row.get(date_field)
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def _period_rows(
    database_tables: dict,
    table_name: str,
    start: date,
    end: date,
    date_field: str = "day",
    status_field: str | None = None,
    active_status: str | None = None,
) -> list[dict]:
    rows = database_tables.get(table_name, [])
    result = []
    for row in rows:
        row_day = _row_date(row, date_field)
        if row_day is None or not start <= row_day <= end:
            continue
        if status_field and row.get(status_field) != active_status:
            continue
        result.append(row)
    return result


def _sum_field(
    database_tables: dict,
    table_name: str,
    field: str,
    start: date,
    end: date,
    date_field: str = "day",
    status_field: str | None = None,
    active_status: str | None = None,
) -> float:
    rows = _period_rows(
        database_tables,
        table_name,
        start,
        end,
        date_field,
        status_field,
        active_status,
    )
    total = 0.0
    for row in rows:
        try:
            total += float(row.get(field) or 0)
        except (TypeError, ValueError):
            continue
    return total


def _sum_answer(
    database_tables: dict,
    table_name: str,
    field: str,
    start: date,
    end: date,
    label: str,
    status_field: str | None = None,
    active_status: str | None = None,
    date_field: str = "day",
) -> str:
    total = _sum_field(
        database_tables,
        table_name,
        field,
        start,
        end,
        date_field,
        status_field,
        active_status,
    )
    return (
        f"{label} pada periode {start.isoformat()} sampai {end.isoformat()} "
        f"adalah {_format_rupiah(total)}."
    )


def _sales_answer(
    database_tables: dict,
    start: date,
    end: date,
) -> str:
    rows = _period_rows(database_tables, "v_daily_summary", start, end)
    total_transactions = sum(int(row.get("transactions") or 0) for row in rows)
    total_cups = sum(int(row.get("cups") or 0) for row in rows)
    total_sales = sum(float(row.get("sales") or 0) for row in rows)
    return (
        f"Penjualan pada periode {start.isoformat()} sampai {end.isoformat()} "
        f"mencapai {total_cups} unit dari {total_transactions} transaksi "
        f"dengan omzet {_format_rupiah(total_sales)}."
    )


def _top_day_answer(
    database_tables: dict,
    start: date,
    end: date,
    field: str,
    label: str,
) -> str:
    rows = _period_rows(database_tables, "v_daily_summary", start, end)
    if not rows:
        return f"Belum ada data {label} pada periode tersebut."
    top = max(rows, key=lambda row: float(row.get(field) or 0))
    return (
        f"{label.capitalize()} tertinggi pada periode ini terjadi "
        f"tanggal {top['day']} sebesar {_format_rupiah(top.get(field))}."
    )


def _why_change_answer(
    database_tables: dict,
    start: date,
    end: date,
    field: str,
    label: str,
) -> str:
    current = _sum_field(
        database_tables,
        "v_daily_summary",
        field,
        start,
        end,
    )
    previous_end = start - timedelta(days=1)
    if start.day == 1:
        previous_start = previous_end.replace(day=1)
    else:
        previous_start = previous_end - timedelta(days=(end - start).days)
    previous = _sum_field(
        database_tables,
        "v_daily_summary",
        field,
        previous_start,
        previous_end,
    )
    if previous == 0:
        return (
            f"Data periode sebelumnya untuk {label} belum cukup untuk "
            "menjelaskan penyebab perubahan."
        )
    difference = current - previous
    percentage = difference / previous * 100
    direction = "naik" if difference >= 0 else "turun"
    return (
        f"{label.capitalize()} {direction} {_format_rupiah(abs(difference))} "
        f"atau {abs(percentage):.1f}% dibanding periode sebelumnya. "
        "Data belum cukup untuk memastikan penyebab pastinya."
    )


def _top_staff_answer(
    database_tables: dict,
    start: date,
    end: date,
) -> str:
    rows = _period_rows(
        database_tables,
        "v_transaction_totals",
        start,
        end,
        date_field="occurred_at",
    )
    totals: dict[int, float] = {}
    for row in rows:
        staff_id = row.get("staff_id")
        if not isinstance(staff_id, int):
            continue
        totals[staff_id] = totals.get(staff_id, 0.0) + float(
            row.get("total_amount") or 0
        )
    if not totals:
        return "Belum ada data staff untuk periode tersebut."
    staff_id, amount = max(totals.items(), key=lambda item: item[1])
    return (
        f"Staff ID {staff_id} memiliki omzet tertinggi pada periode ini "
        f"sebesar {_format_rupiah(amount)}."
    )


def _question_month(normalized: str, period_end: str) -> str | None:
    end = date.fromisoformat(period_end)
    for name, month in _MONTH_NAMES.items():
        if not re.search(rf"\b{re.escape(name)}\b", normalized):
            continue
        year = end.year
        if month > end.month:
            year -= 1
        return f"{year}-{month:02d}"
    return None
