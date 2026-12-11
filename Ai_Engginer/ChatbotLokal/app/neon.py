from __future__ import annotations

import asyncio
from datetime import date
from decimal import Decimal
from typing import Any

import psycopg
from psycopg.rows import dict_row
from psycopg import sql

from .config import Settings

_HISTORY_DATE_COLUMNS = {
    "ai_logs": "created_at",
    "cash_closings": "closing_date",
    "expenses": "spent_at",
    "ingredient_purchase_records": "recorded_at",
    "playbox_rentals": "occurred_at",
    "shifts": "started_at",
    "transactions": "occurred_at",
    "v_daily_ingredient_usage": "day",
    "v_daily_summary": "day",
    "v_daily_system_cash": "day",
    "v_transaction_totals": "occurred_at",
}
_SENSITIVE_COLUMNS = {
    "api_key",
    "admin_pin",
    "jwt_secret",
    "password",
    "password_hash",
    "pin_hash",
    "secret",
    "token",
}
_REDACTED_COLUMNS = {
    "error_message",
    "input_text",
    "output_json",
    "row_data",
    "description",
    "note",
}


class NeonApiError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class NeonClient:
    def __init__(self, settings: Settings) -> None:
        if not settings.database_url:
            raise NeonApiError("DATABASE_URL Neon belum dikonfigurasi.", 500)
        self._database_url = settings.database_url
        self._sem = asyncio.Semaphore(settings.cafe_concurrency)

    async def aclose(self) -> None:
        return None

    @staticmethod
    def _json_value(value: Any) -> Any:
        if isinstance(value, Decimal):
            return float(value)
        if isinstance(value, (date,)):
            return value.isoformat()
        if isinstance(value, dict):
            return {key: NeonClient._json_value(item) for key, item in value.items()}
        if isinstance(value, (list, tuple)):
            return [NeonClient._json_value(item) for item in value]
        return value

    @staticmethod
    def _sanitize_rows(table: str, rows: list[dict]) -> list[dict]:
        sanitized = []
        for row in rows:
            clean = {}
            for key, value in row.items():
                normalized = key.lower()
                if normalized in _SENSITIVE_COLUMNS:
                    continue
                if table == "staff" and normalized == "name":
                    clean[key] = "[REDACTED]"
                elif table == "settings" and normalized == "value":
                    setting_key = str(row.get("key", "")).lower()
                    if any(
                        marker in setting_key
                        for marker in ("secret", "password", "pin", "token", "api_key")
                    ):
                        clean[key] = "[REDACTED]"
                    else:
                        clean[key] = NeonClient._json_value(value)
                elif normalized in _REDACTED_COLUMNS:
                    clean[key] = "[REDACTED]"
                else:
                    clean[key] = NeonClient._json_value(value)
            sanitized.append(clean)
        return sanitized

    def _read_all_tables(
        self,
        start: date,
        end: date,
        sanitize: bool,
    ) -> dict[str, list[dict]]:
        table_query = """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            ORDER BY table_name
        """
        with psycopg.connect(self._database_url, row_factory=dict_row) as connection:
            with connection.cursor() as cursor:
                cursor.execute(table_query)
                table_names = [row["table_name"] for row in cursor.fetchall()]

                result: dict[str, list[dict]] = {}
                for table_name in table_names:
                    table = sql.Identifier("public", table_name)
                    if table_name in _HISTORY_DATE_COLUMNS:
                        date_column = sql.Identifier(_HISTORY_DATE_COLUMNS[table_name])
                        query = sql.SQL(
                            "SELECT * FROM {} WHERE {}::date BETWEEN %s AND %s"
                        ).format(table, date_column)
                        cursor.execute(query, (start, end))
                    elif table_name == "transaction_items":
                        query = sql.SQL(
                            "SELECT ti.* FROM {} ti "
                            "JOIN {} t ON t.id = ti.transaction_id "
                            "WHERE t.occurred_at::date BETWEEN %s AND %s"
                        ).format(
                            sql.Identifier("public", "transaction_items"),
                            sql.Identifier("public", "transactions"),
                        )
                        cursor.execute(query, (start, end))
                    elif table_name == "transaction_item_addons":
                        query = sql.SQL(
                            "SELECT tia.* FROM {} tia "
                            "JOIN {} ti ON ti.id = tia.transaction_item_id "
                            "JOIN {} t ON t.id = ti.transaction_id "
                            "WHERE t.occurred_at::date BETWEEN %s AND %s"
                        ).format(
                            sql.Identifier("public", "transaction_item_addons"),
                            sql.Identifier("public", "transaction_items"),
                            sql.Identifier("public", "transactions"),
                        )
                        cursor.execute(query, (start, end))
                    elif table_name == "transaction_usages":
                        query = sql.SQL(
                            "SELECT tu.* FROM {} tu "
                            "JOIN {} ti ON ti.id = tu.transaction_item_id "
                            "JOIN {} t ON t.id = ti.transaction_id "
                            "WHERE t.occurred_at::date BETWEEN %s AND %s"
                        ).format(
                            sql.Identifier("public", "transaction_usages"),
                            sql.Identifier("public", "transaction_items"),
                            sql.Identifier("public", "transactions"),
                        )
                        cursor.execute(query, (start, end))
                    else:
                        cursor.execute(sql.SQL("SELECT * FROM {}").format(table))

                    rows = cursor.fetchall()
                    result[table_name] = (
                        self._sanitize_rows(table_name, rows)
                        if sanitize
                        else [
                            {
                                key: self._json_value(value)
                                for key, value in row.items()
                            }
                            for row in rows
                        ]
                    )
        return result

    def _read_menus(self) -> list[dict]:
        query = """
            SELECT c.menu_id AS id, c.name, c.category, c.price,
                   m.is_active AS available, c.recipe_status, c.hpp
            FROM v_menu_costing c
            JOIN menus m ON m.id = c.menu_id
            WHERE m.is_active = TRUE
            ORDER BY c.name
        """
        with psycopg.connect(self._database_url, row_factory=dict_row) as connection:
            with connection.cursor() as cursor:
                cursor.execute(query)
                rows = cursor.fetchall()

        return [
            {
                **row,
                "price": float(row["price"]) if row["price"] is not None else None,
                "hpp": float(row["hpp"]) if row["hpp"] is not None else None,
            }
            for row in rows
        ]

    def _read_transactions_range(
        self,
        start: date,
        end: date,
    ) -> list[list[dict]]:
        query = """
            SELECT
                (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date AS day,
                v.status,
                (
                    SELECT string_agg(
                        ti.qty::text || '× ' || m.name ||
                            COALESCE(' (' || ad.txt || ')', ''),
                        ', ' ORDER BY ti.line_no
                    )
                    FROM transaction_items ti
                    JOIN menus m ON m.id = ti.menu_id
                    LEFT JOIN LATERAL (
                        SELECT string_agg(
                            a.name ||
                                CASE WHEN x.qty > 1 THEN ' ×' || x.qty::text ELSE '' END,
                            ', ' ORDER BY a.name
                        ) AS txt
                        FROM transaction_item_addons x
                        JOIN addons a ON a.id = x.addon_id
                        WHERE x.transaction_item_id = ti.id
                    ) ad ON TRUE
                    WHERE ti.transaction_id = v.transaction_id
                ) AS items_summary
            FROM v_transaction_totals v
            JOIN transactions t ON t.id = v.transaction_id
            WHERE (v.occurred_at AT TIME ZONE 'Asia/Makassar')::date
                    BETWEEN %s AND %s
              AND v.status = 'SELESAI'
            ORDER BY v.occurred_at
        """
        with psycopg.connect(self._database_url, row_factory=dict_row) as connection:
            with connection.cursor() as cursor:
                cursor.execute(query, (start, end))
                rows = cursor.fetchall()

        grouped: dict[date, list[dict]] = {}
        for row in rows:
            grouped.setdefault(row["day"], []).append({
                "status": row["status"],
                "items_summary": row["items_summary"],
            })

        return [
            grouped.get(start.fromordinal(start.toordinal() + offset), [])
            for offset in range((end - start).days + 1)
        ]

    async def get_menus(self) -> list[dict]:
        try:
            async with self._sem:
                return await asyncio.to_thread(self._read_menus)
        except psycopg.Error as exc:
            raise NeonApiError("Gagal membaca menu dari Neon.") from exc

    async def get_all_tables(
        self,
        start: date,
        end: date,
        sanitize: bool = True,
    ) -> dict[str, list[dict]]:
        try:
            async with self._sem:
                return await asyncio.to_thread(
                    self._read_all_tables,
                    start,
                    end,
                    sanitize,
                )
        except psycopg.Error as exc:
            raise NeonApiError("Gagal membaca seluruh tabel dari Neon.") from exc

    async def get_transactions_range(
        self,
        start: date,
        end: date,
    ) -> list[list[dict]]:
        try:
            async with self._sem:
                return await asyncio.to_thread(self._read_transactions_range, start, end)
        except psycopg.Error as exc:
            raise NeonApiError("Gagal membaca transaksi dari Neon.") from exc

    async def get_transactions(self, day: date) -> list[dict]:
        return (await self.get_transactions_range(day, day))[0]
