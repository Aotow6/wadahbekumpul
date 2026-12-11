"""Orkestrasi: ambil menu + penjualan dari API kafe, lalu jalankan algoritma."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .client import CafeClient
from .config import Settings
from .models import (Menu, Period, RankingRow, RecommendationReport, SalesRankingReport)
from .recommender import Mode, rank_by_slowest, recommend
from .sales import SalesCollector, Source


class PromoService:
    def __init__(self, client: CafeClient, collector: SalesCollector, settings: Settings) -> None:
        self._client = client
        self._collector = collector
        self._settings = settings

    async def _load(self, days: int, source: Source, exclude_categories: set[str], as_of: date | None = None):
        tz = ZoneInfo(self._settings.timezone)
        today = as_of or datetime.now(tz).date()
        day_list = [today - timedelta(days=i) for i in range(days - 1, -1, -1)]

        raw = await self._client.get_menus()
        menus = [
            Menu(
                id=int(m["id"]),
                name=m["name"],
                category=m.get("category"),
                price=int(m["price"]),
                hpp=float(m["hpp"]) if m.get("hpp") is not None else None,
            )
            for m in raw
            if (m.get("category") or "").lower() not in exclude_categories
        ]
        sales, warnings = await self._collector.collect(day_list, menus, source)
        period = Period(start=day_list[0], end=day_list[-1], days=days)
        return menus, sales, warnings, period

    async def recommendations(
        self, *, days: int, top_n: int, mode: Mode, source: Source, exclude_categories: set[str], as_of: date | None = None
    ) -> RecommendationReport:
        menus, sales, warnings, period = await self._load(days, source, exclude_categories, as_of)
        recs, skipped, more = recommend(
            menus, sales, self._settings.promo, days=days, top_n=top_n, mode=mode
        )
        return RecommendationReport(
            generated_at=datetime.now(timezone.utc),
            period=period, source=source, mode=mode,
            recommendations=recs, skipped=skipped, warnings=warnings + more,
        )

    async def sales_ranking(
        self, *, days: int, source: Source, exclude_categories: set[str], as_of: date | None = None
    ) -> SalesRankingReport:
        menus, sales, warnings, period = await self._load(days, source, exclude_categories, as_of)
        rows = [
            RankingRow(rank=i, menu_id=m.id, name=m.name, category=m.category, price=m.price,
                       units_sold=s.units, revenue=s.revenue, last_sold_at=s.last_sold_at)
            for i, (m, s) in enumerate(rank_by_slowest(menus, sales), start=1)
        ]
        return SalesRankingReport(
            generated_at=datetime.now(timezone.utc), period=period, source=source,
            ranking=rows, warnings=warnings,
        )
